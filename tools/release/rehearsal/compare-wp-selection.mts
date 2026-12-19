import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isolatedEnv } from './lib/environment.mts';
import { run } from './lib/exec.mts';
import { createRemote, git } from './lib/git-remote.mts';

const branches = {
	'wp/6.4': 'd670451b89440c5df544668dff80f0c53c768699',
	'wp/6.5': 'f1b456d5b1ccb28c398c031f0704d5d99461baea',
	'wp/6.6': '3c116d9fff34fabea523c1f89c6c8c5db418c30a',
	'wp/6.7': '71b23dd983241e0819c07922e7b20c0560b62703',
	'wp/6.8': '1f5884b0e825199dc9a97d037b753acb3f871aec',
	'wp/6.9': 'd0701eb1ed1aa36397cfd82952c739851d4f7e5d',
	'wp/7.2': '616b106293ce00eda335743991c001e58e8f3db3',
};
const noTagCase = 'wp/7.2';
const publishedSource = '8d30f92cbbde3ddf781c8799443c649befbbcb88';
const publishedTag = 'refs/tags/@wordpress/a11y@5.0.0';
const { positionals, values } = parseArgs( {
	allowPositionals: true,
	options: { source: { type: 'string', default: '.' } },
} );
const [ plannerCheckout, lerna7, lerna8, lerna10 ] = positionals;
if ( positionals.length !== 4 ) {
	throw new Error(
		'Usage: node tools/release/rehearsal/compare-wp-selection.mts <planner checkout> <Lerna 7 CLI> <Lerna 8 CLI> <Lerna 10 CLI> [--source <Git checkout>]'
	);
}
const lernaByBranch = {
	'wp/6.4': lerna7,
	'wp/6.5': lerna7,
	'wp/6.6': lerna7,
	'wp/6.7': lerna7,
	'wp/6.8': lerna8,
	'wp/6.9': lerna8,
	'wp/7.2': lerna10,
};
const sourceRepo = resolve( values.source );
const planner = resolve( plannerCheckout );
const plannerCommit = await git( [ 'rev-parse', 'HEAD' ], { cwd: planner } );
const { planPackageVersions } = await import(
	pathToFileURL( join( planner, 'tools/release/version-plan.mts' ) ).href
);
const root = mkdtempSync( join( tmpdir(), 'wp-selection-' ) );
const env = isolatedEnv( {
	root,
	binDirs: [ dirname( process.execPath ) ],
	userconfig: join( root, 'empty.npmrc' ),
	token: '',
	extra: {
		GIT_ALLOW_PROTOCOL: 'file',
		GIT_NO_LAZY_FETCH: '1',
		GIT_AUTHOR_NAME: 'Release rehearsal',
		GIT_AUTHOR_EMAIL: 'release-test@example.com',
		GIT_AUTHOR_DATE: '2026-12-14T00:00:00Z',
		GIT_COMMITTER_NAME: 'Release rehearsal',
		GIT_COMMITTER_EMAIL: 'release-test@example.com',
		GIT_COMMITTER_DATE: '2026-12-14T00:00:00Z',
		NX_DAEMON: 'false',
		NX_ISOLATE_PLUGINS: 'false',
		NX_NATIVE_FILE_CACHE: 'false',
		npm_config_offline: 'true',
	},
} );

try {
	const remote = join( root, 'remote.git' );
	await createRemote( {
		dir: remote,
		sourceRepo,
		branches: { ...branches, trunk: branches[ noTagCase ] },
		includeTags: true,
		asOf: '2026-12-14T00:00:00Z',
		nodePath: process.execPath,
		env,
	} );
	async function compareBranch( branch: string, commit: string ) {
		const cwd = join( root, branch.replace( '/', '-' ) );
		const options = { cwd, env };
		const cli = resolve( lernaByBranch[ branch ] );
		const ref = `refs/heads/${ branch }:refs/remotes/origin/${ branch }`;
		await git( [ 'init', '--initial-branch=trunk', cwd ], {
			cwd: root,
			env,
		} );
		await git( [ 'remote', 'add', 'origin', remote ], options );
		await git(
			[ 'fetch', '--no-tags', '--depth=999', 'origin', ref ],
			options
		);
		await git( [ 'checkout', branch ], options );
		assert.equal( await git( [ 'rev-parse', 'HEAD' ], options ), commit );
		assert.equal( await git( [ 'tag' ], options ), '' );

		async function select() {
			const selection = await run(
				process.execPath,
				[ cli, 'changed', '--json' ],
				{ ...options, check: false }
			);
			const noChanges =
				selection.code === 1 &&
				/No changed packages/i.test( selection.stderr );
			assert.ok( selection.code === 0 || noChanges, selection.stderr );
			const lerna = noChanges
				? []
				: JSON.parse( selection.stdout )
						.map( ( { name } ) => name )
						.sort();
			const { baselineTag, baselineCommit, packages } =
				planPackageVersions( cwd, 'patch' );
			assert.deepEqual(
				packages.map( ( { name } ) => name ).sort(),
				lerna
			);
			return { baselineTag, baselineCommit, packages: lerna };
		}

		const withoutTags = await select();
		const boundaries = await git(
			[ 'rev-list', '--first-parent', 'HEAD' ],
			options
		);
		const shallowPath = join( cwd, '.git', 'shallow' );
		const shallow = readFileSync( shallowPath, 'utf8' );
		await git( [ 'fetch', '--depth=999', 'origin', branch ], options );
		await git( [ 'fetch', 'origin', ref ], options );
		assert.equal(
			await git( [ 'rev-list', '--first-parent', 'HEAD' ], options ),
			boundaries
		);
		assert.equal( readFileSync( shallowPath, 'utf8' ), shallow );
		const withTags = await select();
		assert.equal( withoutTags.baselineCommit, null );
		assert.ok( withoutTags.packages.length > 90 );
		assert.equal(
			withTags.packages.length,
			branch === noTagCase ? 118 : 0
		);
		assert.equal( withTags.baselineCommit === null, branch === noTagCase );
		const fetchedTags = ( await git( [ 'tag' ], options ) )
			.split( '\n' )
			.filter( Boolean ).length;
		let withPublishedSource;
		if ( branch === noTagCase ) {
			await git(
				[
					'fetch',
					'--depth=1',
					'--no-tags',
					'origin',
					`${ publishedTag }:${ publishedTag }`,
				],
				options
			);
			assert.equal(
				await git(
					[ 'rev-parse', `${ publishedTag }^{commit}` ],
					options
				),
				publishedSource
			);
			const tree = await git(
				[ 'rev-parse', `${ commit }^{tree}` ],
				options
			);
			const comparison = await git(
				[
					'commit-tree',
					tree,
					'-p',
					publishedSource,
					'-m',
					'Compare the WordPress tree with the published package source',
				],
				options
			);
			await git( [ 'checkout', '--detach', comparison ], options );
			withPublishedSource = await select();
			assert.equal( withPublishedSource.baselineCommit, publishedSource );
			assert.equal( withPublishedSource.packages.length, 70 );
		}
		console.error(
			`${ branch }: ${ withoutTags.packages.length } without tags, ${ withTags.packages.length } after fetch.`
		);
		const lerna = (
			await run( process.execPath, [ cli, '--version' ], options )
		).stdout.trim();
		rmSync( cwd, { recursive: true } );
		return {
			branch,
			commit,
			lerna,
			fetchedTags,
			withoutTags,
			withTags,
			withPublishedSource,
		};
	}
	const outcomes = await Promise.allSettled(
		Object.entries( branches ).map( ( [ branch, commit ] ) =>
			compareBranch( branch, commit )
		)
	);
	const cases = outcomes.map( ( outcome ) => {
		if ( outcome.status === 'rejected' ) {
			throw outcome.reason;
		}
		return outcome.value;
	} );
	assert.equal(
		await git( [ 'rev-parse', 'HEAD' ], { cwd: planner, env } ),
		plannerCommit
	);
	console.log(
		JSON.stringify(
			{
				planner: plannerCommit,
				cases,
			},
			null,
			2
		)
	);
} finally {
	rmSync( root, { force: true, recursive: true } );
}
