import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, test } from 'vitest';
import { packPackages } from '../pack-packages.mts';

const onExit: ( callback: () => void ) => () => void = createRequire(
	import.meta.url
)( 'signal-exit' );

const temp = mkdtempSync( join( tmpdir(), 'pack-packages-test-' ) );
const originalCache = process.env.npm_config_cache;
beforeAll( () => {
	process.env.npm_config_cache = join( temp, 'npm-cache' );
} );
afterAll( () => {
	if ( originalCache === undefined ) {
		delete process.env.npm_config_cache;
	} else {
		process.env.npm_config_cache = originalCache;
	}
	rmSync( temp, { recursive: true, force: true } );
} );

const target = { name: '@fixture/consumer', version: '2.0.0' };
const leaf = { name: '@fixture/leaf', version: '3.0.0-next.0' };
const manifestPath = 'packages/consumer/package.json';
const log = ( marker: string ) =>
	`node -e "require('node:fs').appendFileSync(process.env.INIT_CWD + '/../../trace', '${ marker } ')"`;

function fixture(
	directory: string,
	files: Record< string, string > = {},
	{
		modes = {},
		ignored = [],
	}: { modes?: Record< string, number >; ignored?: string[] } = {}
) {
	const checkout = join( temp, directory, 'checkout' );
	const output = join( temp, directory, 'output' );
	const git = ( ...args: string[] ) =>
		execFileSync( 'git', [ '-c', 'core.hooksPath=/dev/null', ...args ], {
			cwd: checkout,
			encoding: 'utf8',
		} ).trim();
	for ( const [ file, content ] of Object.entries( {
		'.gitignore': 'trace\nbuild/\n',
		'package.json': JSON.stringify( {
			name: 'repo',
			private: true,
			workspaces: [ 'packages/*' ],
		} ),
		'LICENSE.md': 'repository license\n',
		'packages/leaf/package.json': JSON.stringify( leaf ),
		'packages/tooling/package.json': JSON.stringify( {
			name: '@fixture/tooling',
			version: '1.0.0',
			private: true,
		} ),
		[ manifestPath ]: JSON.stringify( target ),
		...files,
	} ) ) {
		const path = join( checkout, file );
		mkdirSync( dirname( path ), { recursive: true } );
		writeFileSync( path, content );
	}
	for ( const [ file, mode ] of Object.entries( modes ) ) {
		chmodSync( join( checkout, file ), mode );
	}
	git( 'init', '-q', '--template=' );
	git( 'add', '.' );
	if ( ignored.length ) {
		git( 'add', '--force', '--', ...ignored );
	}
	git(
		'-c',
		'user.name=Packing test',
		'-c',
		'user.email=packing@example.test',
		'-c',
		'commit.gpgsign=false',
		'commit',
		'-qm',
		'Prepare publication'
	);
	return { checkout, output, git, commit: git( 'rev-parse', 'HEAD' ) };
}

test(
	'packs only requested versions with their licenses, build outputs and lifecycle phases',
	{ timeout: 30_000 },
	async () => {
		const postpack = log( 'package-postpack' );
		const original = JSON.stringify(
			{
				...target,
				files: [ 'build', 'bin.js' ],
				bin: { run: 'bin.js' },
				dependencies: { [ leaf.name ]: 'file:../leaf' },
				optionalDependencies: { [ leaf.name ]: 'file:../leaf' },
				peerDependencies: {
					[ leaf.name ]: 'file:../leaf',
					external: '>=1',
				},
				devDependencies: {
					[ leaf.name ]: 'file:../leaf',
					'@fixture/tooling': 'file:../tooling',
				},
				scripts: {
					prepublish: log( 'package-prepublish' ),
					prepare: log( 'package-prepare' ),
					prepublishOnly: log( 'package-prepublishOnly' ),
					preprepack: log( 'unexpected' ),
					prepack: log( 'package-prepack' ),
					postpack,
					publish: log( 'unexpected' ),
				},
			},
			null,
			'  '
		);
		const { checkout, output, git, commit } = fixture( 'pack', {
			'package.json': JSON.stringify( {
				name: 'repo',
				private: true,
				workspaces: [ 'packages/*' ],
				scripts: {
					prepublish:
						"node -e \"require('node:fs').appendFileSync('trace', 'root-prepublish ')\"",
					prepublishOnly: 'npm run build',
					build: "node -e \"const fs = require('node:fs'); const path = 'packages/consumer/build'; fs.mkdirSync(path, { recursive: true }); fs.writeFileSync(path + '/index.js', 'module.exports = 42'); fs.appendFileSync('trace', 'root-build ')\"",
					postpack:
						"node -e \"require('node:fs').appendFileSync('trace', 'root-postpack')\"",
				},
			} ),
			[ manifestPath ]: original,
			'packages/consumer/bin.js': '#!/usr/bin/env node\n',
			'packages/consumer/exclude.txt': 'excluded by files\n',
			'packages/consumer/LICENSE': 'package license\n',
		} );
		const [ packed ] = await packPackages(
			checkout,
			commit,
			[ target ],
			output
		);
		assert.equal( packed.name, target.name );
		assert.equal( packed.version, target.version );
		const entry = ( path: string ) =>
			execFileSync( 'tar', [ '-xOf', packed.path, `package/${ path }` ], {
				encoding: 'utf8',
			} );
		const manifest = JSON.parse( entry( 'package.json' ) );
		assert.equal( manifest.gitHead, commit );
		assert.deepEqual( manifest.dependencies, {
			[ leaf.name ]: '^3.0.0-next.0',
		} );
		assert.deepEqual(
			manifest.optionalDependencies,
			manifest.dependencies
		);
		assert.deepEqual( manifest.peerDependencies, {
			...manifest.dependencies,
			external: '>=1',
		} );
		assert.deepEqual(
			manifest.devDependencies,
			JSON.parse( original ).devDependencies
		);
		assert.equal( entry( 'LICENSE' ), 'package license\n' );
		assert.equal( entry( 'build/index.js' ), 'module.exports = 42' );
		const paths = execFileSync( 'tar', [ '-tf', packed.path ], {
			encoding: 'utf8',
		} );
		assert.doesNotMatch( paths, /exclude\.txt|LICENSE\.md/ );
		assert.equal(
			packed.integrity,
			'sha512-' +
				createHash( 'sha512' )
					.update( readFileSync( packed.path ) )
					.digest( 'base64' )
		);
		assert.equal(
			readFileSync( join( checkout, 'trace' ), 'utf8' ),
			'root-prepublish root-build package-prepublish package-prepare package-prepublishOnly package-prepack package-postpack root-postpack'
		);
		assert.equal(
			readFileSync( join( checkout, manifestPath ), 'utf8' ),
			original
		);
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test(
	'rejects a private runtime link before starting any build',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, commit } = fixture( 'private-link', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				dependencies: { '@fixture/tooling': 'file:../tooling' },
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			/must point to a public package/
		);
	}
);

test(
	'rejects a changed packed manifest and discards every archive',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, git, commit } = fixture( 'invalid-manifest', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				scripts: {
					prepack:
						"node -e \"const fs = require('node:fs'); const p = require('./package.json'); p.gitHead = 'wrong'; fs.writeFileSync('package.json', JSON.stringify(p))\"",
				},
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ leaf, target ], output ),
			/unexpected package.json/
		);
		assert.deepEqual( readdirSync( output ), [] );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test(
	'restores manifests and licenses when a package lifecycle fails',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, git, commit } = fixture( 'failed-hook', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				scripts: { prepack: 'node -e "process.exit(1)"' },
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ leaf, target ], output ),
			/npm run prepack failed/
		);
		assert.deepEqual( readdirSync( output ), [] );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test(
	'empty pending set needs no checkout or output directory',
	{ timeout: 30_000 },
	async () => {
		assert.deepEqual(
			await packPackages( '/missing', '', [], '/missing' ),
			[]
		);
	}
);

test(
	'rejects an archive modified by postpack',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, git, commit } = fixture( 'changed-archive', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				scripts: {
					postpack:
						"node -e \"const fs = require('node:fs'); const output = '../../../output'; const packed = output + '/' + fs.readdirSync(output)[0]; fs.appendFileSync(packed + '/' + fs.readdirSync(packed)[0], 'changed')\"",
				},
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			/changed after npm packed/
		);
		assert.deepEqual( readdirSync( output ), [] );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test(
	'normalizes bare relative paths in published dependency fields',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, git, commit } = fixture( 'relative-links', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				dependencies: { [ leaf.name ]: '../leaf' },
				optionalDependencies: { [ leaf.name ]: '../leaf' },
				peerDependencies: { [ leaf.name ]: '../leaf' },
				devDependencies: { [ leaf.name ]: '../leaf' },
			} ),
		} );
		const [ packed ] = await packPackages(
			checkout,
			commit,
			[ target ],
			output
		);
		const manifest = JSON.parse(
			execFileSync(
				'tar',
				[ '-xOf', packed.path, 'package/package.json' ],
				{ encoding: 'utf8' }
			)
		);
		for ( const field of [
			'dependencies',
			'optionalDependencies',
			'peerDependencies',
		] ) {
			assert.deepEqual( manifest[ field ], {
				[ leaf.name ]: '^3.0.0-next.0',
			} );
		}
		assert.deepEqual( manifest.devDependencies, {
			[ leaf.name ]: '../leaf',
		} );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test(
	'rejects a relative path with no prepared target',
	{ timeout: 30_000 },
	async () => {
		const { checkout, output, commit } = fixture( 'missing-relative-link', {
			[ manifestPath ]: JSON.stringify( {
				...target,
				dependencies: { [ leaf.name ]: '../missing' },
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			/must point to a public package/
		);
	}
);

test.each( [ 'SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT' ] )(
	'restores the checkout and permits a retry after %s during the build',
	{ timeout: 30_000 },
	async ( signal ) => {
		const { checkout, output, git, commit } = fixture( signal, {
			'package.json': JSON.stringify( {
				name: 'repo',
				private: true,
				scripts: {
					prepack: `node -e "if(process.env.GUTENBERG_TEST_PACKER_PID) process.kill(Number(process.env.GUTENBERG_TEST_PACKER_PID), '${ signal }')"`,
				},
			} ),
		} );
		const packer = new URL( '../pack-packages.mts', import.meta.url );
		const result = spawnSync(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				`import { packPackages } from '${ packer }';
				process.env.GUTENBERG_TEST_PACKER_PID = String(process.pid);
				const [ checkout, commit, pending, output ] = process.argv.slice(1);
				let error;
				try {
					await packPackages(checkout, commit, JSON.parse(pending), output);
				} catch (caught) {
					error = caught instanceof Error && { message: caught.message, cause: caught.cause };
				} finally {
					console.log(JSON.stringify({ finally: true, error }));
				}`,
				checkout,
				commit,
				JSON.stringify( [ leaf, target ] ),
				output,
			],
			{ timeout: 15_000, killSignal: 'SIGKILL' }
		);
		assert.equal( result.status, 0, result.stderr.toString() );
		assert.deepEqual(
			JSON.parse(
				result.stdout.toString().trimEnd().split( '\n' ).pop()!
			),
			{
				finally: true,
				error: {
					message: `Packing was interrupted by ${ signal }.`,
					cause: signal,
				},
			}
		);
		assert.equal( git( 'status', '--porcelain' ), '' );
		assert.deepEqual( readdirSync( output ), [] );
		const packed = await packPackages(
			checkout,
			commit,
			[ leaf, target ],
			output
		);
		assert.equal( packed.length, 2 );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test( 'stops on the caller signal without listening for process signals', async () => {
	const { checkout, output, git, commit } = fixture( 'caller-signal', {
		'package.json': JSON.stringify( {
			name: 'repo',
			private: true,
			scripts: {
				prepack:
					"node -e \"require('node:fs').writeFileSync('trace', ''); setTimeout(() => {}, 2000)\"",
			},
		} ),
	} );
	// Keep signal-exit loaded so that running npm adds no process listeners.
	const removeExitListener = onExit( () => {} );
	const listeners = () =>
		[ 'SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT' ].map( ( name ) =>
			process.listenerCount( name )
		);
	const before = listeners();
	const controller = new AbortController();
	try {
		const packing = packPackages(
			checkout,
			commit,
			[ leaf, target ],
			output,
			{ signal: controller.signal }
		);
		while ( ! existsSync( join( checkout, 'trace' ) ) ) {
			await new Promise( ( resolve ) => setTimeout( resolve, 20 ) );
		}
		assert.deepEqual( listeners(), before );
		controller.abort( 'stop' );
		await assert.rejects(
			packing,
			( error ) => error instanceof Error && error.cause === 'stop'
		);
	} finally {
		removeExitListener();
	}
	assert.equal( git( 'status', '--porcelain' ), '' );
	assert.deepEqual( readdirSync( output ), [] );
} );

test( 'resolves nested directory links and preserves remote dependencies', async () => {
	const specifier = 'src/../../leaf';
	const external = {
		alias: 'npm:@fixture/alias@^1',
		hosted: 'owner/repo#main',
		url: 'https://example.org/releases/remote.tgz',
	};
	const { checkout, output, commit } = fixture( 'nested', {
		[ manifestPath ]: JSON.stringify( {
			...target,
			dependencies: { [ leaf.name ]: specifier, ...external },
			devDependencies: { [ leaf.name ]: specifier },
		} ),
	} );
	const [ packed ] = await packPackages(
		checkout,
		commit,
		[ target ],
		output
	);
	const manifest = JSON.parse(
		execFileSync( 'tar', [ '-xOf', packed.path, 'package/package.json' ], {
			encoding: 'utf8',
		} )
	);
	assert.deepEqual( manifest.dependencies, {
		[ leaf.name ]: '^3.0.0-next.0',
		...external,
	} );
	assert.deepEqual( manifest.devDependencies, { [ leaf.name ]: specifier } );
} );

test.each( [
	[ 'dependencies', './.local' ],
	[ 'dependencies', '.local' ],
	[ 'optionalDependencies', '~/local' ],
	[ 'peerDependencies', 'nested/deps/missing' ],
	[ 'dependencies', 'archive.tgz' ],
] )(
	'rejects a local %s entry %s without a public target',
	async ( field, specifier ) => {
		const { checkout, output, commit } = fixture(
			specifier.replaceAll( '/', '-' ),
			{
				[ manifestPath ]: JSON.stringify( {
					...target,
					[ field ]: { [ leaf.name ]: specifier },
				} ),
			}
		);
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			/must point to a public package/
		);
	}
);

test.each( [
	[
		'exports',
		{ '.': { import: './module.js', default: './index.js' } },
		"p.exports['.']",
	],
	[
		'imports',
		{ '#internal': { import: './module.js', default: './index.js' } },
		"p.imports['#internal']",
	],
	[
		'typesVersions',
		{ '>=5.0': { '*': [ 'ts5/*' ] }, '*': { '*': [ 'old/*' ] } },
		'p.typesVersions',
	],
] )(
	'rejects a hook that changes only the key order in %s',
	async ( field, value, reordered ) => {
		const { checkout, output, git, commit } = fixture( field, {
			[ manifestPath ]: JSON.stringify( {
				...target,
				[ field ]: value,
				scripts: {
					prepack: `node -e "const p = require('./package.json'); ${ reordered } = Object.fromEntries(Object.entries(${ reordered }).reverse()); require('node:fs').writeFileSync('package.json', JSON.stringify(p))"`,
				},
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			/unexpected package.json/
		);
		assert.deepEqual( readdirSync( output ), [] );
		assert.equal( git( 'status', '--porcelain' ), '' );
	}
);

test.each( [
	[ '644', true ],
	[ '755', false ],
] )(
	'checks the mode of a nested bin committed as %s',
	async ( mode, rejected ) => {
		const bin = 'packages/consumer/bin/run.js';
		const { checkout, output, commit } = fixture(
			`bin-${ mode }`,
			{
				[ manifestPath ]: JSON.stringify( {
					...target,
					bin: { run: './bin/run.js' },
				} ),
				[ bin ]: '#!/usr/bin/env node\n',
			},
			{ modes: { [ bin ]: parseInt( mode, 8 ) } }
		);
		const packing = packPackages( checkout, commit, [ target ], output );
		if ( rejected ) {
			await assert.rejects(
				packing,
				/needs an executable \.\/bin\/run\.js/
			);
		} else {
			assert.equal( ( await packing ).length, 1 );
		}
	}
);

test( 'rejects a hook that changes the temporary license copy', async () => {
	const { checkout, output, git, commit } = fixture( 'changed-license', {
		[ manifestPath ]: JSON.stringify( {
			...target,
			scripts: {
				prepack:
					"node -e \"require('node:fs').appendFileSync('LICENSE.md', 'changed')\"",
			},
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/missing or changed LICENSE\.md/
	);
	assert.equal( git( 'status', '--porcelain' ), '' );
} );

test( 'rejects a hook that changes a tracked file', async () => {
	const { checkout, output, commit } = fixture( 'changed-tracked-file', {
		'package.json': JSON.stringify( {
			name: 'repo',
			private: true,
			workspaces: [ 'packages/*' ],
			scripts: {
				prepack:
					"node -e \"require('node:fs').appendFileSync('notes.txt', 'changed')\"",
			},
		} ),
		'notes.txt': 'committed\n',
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		{
			message:
				'A release hook changed the publishing checkout:\n M notes.txt',
		}
	);
	assert.deepEqual( readdirSync( output ), [] );
} );

test( 'rejects a hook that leaves an untracked file', async () => {
	const { checkout, output, commit } = fixture( 'untracked-file', {
		'package.json': JSON.stringify( {
			name: 'repo',
			private: true,
			workspaces: [ 'packages/*' ],
			scripts: {
				prepack:
					"node -e \"require('node:fs').writeFileSync('generated.txt', '')\"",
			},
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		{
			message:
				'A release hook changed the publishing checkout:\n?? generated.txt',
		}
	);
	assert.deepEqual( readdirSync( output ), [] );
} );

test( 'rejects a hook that moves HEAD', async () => {
	const { checkout, output, commit } = fixture( 'moved-head', {
		'package.json': JSON.stringify( {
			name: 'repo',
			private: true,
			workspaces: [ 'packages/*' ],
			scripts: {
				prepack:
					'git -c user.name=Hook -c user.email=hook@example.test -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -q --allow-empty -m hook',
			},
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/changed commits during packing/
	);
	assert.deepEqual( readdirSync( output ), [] );
} );

test( 'refuses a checkout with uncommitted changes and lists them', async () => {
	const { checkout, output, commit } = fixture( 'dirty' );
	const message =
		'Use a clean publishing checkout when packing a release. Uncommitted changes:';
	writeFileSync( join( checkout, 'LICENSE.md' ), 'changed\n' );
	writeFileSync( join( checkout, 'notes.txt' ), 'uncommitted\n' );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		{
			message: `${ message }\n M LICENSE.md\n?? notes.txt`,
		}
	);
	for ( let index = 10; index < 33; index++ ) {
		writeFileSync( join( checkout, `notes-${ index }.txt` ), '' );
	}
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		{
			message: [
				message,
				' M LICENSE.md',
				...Array.from(
					{ length: 19 },
					( _, index ) => `?? notes-${ index + 10 }.txt`
				),
				'and 5 more',
			].join( '\n' ),
		}
	);
} );

test( 'ignores npm workspace settings in the environment', async () => {
	const { checkout, output, git, commit } = fixture( 'workspace-env' );
	const saved = {
		npm_config_workspace: process.env.npm_config_workspace,
		npm_config_include_workspace_root:
			process.env.npm_config_include_workspace_root,
	};
	process.env.npm_config_workspace = 'packages/leaf';
	process.env.npm_config_include_workspace_root = 'true';
	try {
		const [ packed ] = await packPackages(
			checkout,
			commit,
			[ target ],
			output
		);
		assert.equal( packed.name, target.name );
	} finally {
		for ( const [ key, value ] of Object.entries( saved ) ) {
			if ( value === undefined ) {
				delete process.env[ key ];
			} else {
				process.env[ key ] = value;
			}
		}
	}
	assert.equal( git( 'status', '--porcelain' ), '' );
} );

test( 'keeps a committed package file that matches a root ignore rule', async () => {
	const kept = 'packages/consumer/coverage/keep.js';
	const { checkout, output, commit } = fixture(
		'root-ignore',
		{
			'.gitignore': 'trace\nbuild/\ncoverage/\n',
			[ kept ]: 'kept\n',
		},
		{ ignored: [ kept ] }
	);
	const [ packed ] = await packPackages(
		checkout,
		commit,
		[ target ],
		output
	);
	assert.match(
		execFileSync( 'tar', [ '-tf', packed.path ], { encoding: 'utf8' } ),
		/^package\/coverage\/keep\.js$/m
	);
} );

test( 'rejects a directory link whose key names another package', async () => {
	const { checkout, output, commit } = fixture( 'alias-key', {
		[ manifestPath ]: JSON.stringify( {
			...target,
			dependencies: { 'leaf-alias': 'file:../leaf' },
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/must point to a public package/
	);
} );

test( 'rejects a directory link to a package with an invalid version', async () => {
	const { checkout, output, commit } = fixture( 'invalid-link-version', {
		'packages/leaf/package.json': JSON.stringify( {
			...leaf,
			version: '3',
		} ),
		[ manifestPath ]: JSON.stringify( {
			...target,
			dependencies: { [ leaf.name ]: 'file:../leaf' },
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/must point to a public package/
	);
} );

test( 'rejects a bin that the archive does not include', async () => {
	const { checkout, output, commit } = fixture( 'bin-missing', {
		[ manifestPath ]: JSON.stringify( {
			...target,
			bin: { run: 'bin/run.js' },
		} ),
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/needs an executable bin\/run\.js/
	);
} );

test( 'rejects an archive path that contains a backslash', async () => {
	const { checkout, output, commit } = fixture( 'backslash-path', {
		'packages/consumer/build\\index.js': 'module.exports = 42;\n',
	} );
	await assert.rejects(
		packPackages( checkout, commit, [ target ], output ),
		/has an invalid file list/
	);
} );

test.each( [ 'dependencies', 'optionalDependencies' ] )(
	'rejects a registry range on a workspace package in %s',
	async ( field ) => {
		const { checkout, output, commit } = fixture( `range-${ field }`, {
			[ manifestPath ]: JSON.stringify( {
				...target,
				[ field ]: { [ leaf.name ]: '^3.0.0-next.0' },
			} ),
		} );
		await assert.rejects(
			packPackages( checkout, commit, [ target ], output ),
			new RegExp(
				`${ field }: @fixture/leaf \\(\\^3\\.0\\.0-next\\.0\\) must be a directory link`
			)
		);
	}
);

test( 'keeps a peer range on a workspace package', async () => {
	const { checkout, output, commit } = fixture( 'peer-range', {
		[ manifestPath ]: JSON.stringify( {
			...target,
			peerDependencies: { [ leaf.name ]: '>=3.0.0-next.0' },
		} ),
	} );
	const [ packed ] = await packPackages(
		checkout,
		commit,
		[ target ],
		output
	);
	const manifest = JSON.parse(
		execFileSync( 'tar', [ '-xOf', packed.path, 'package/package.json' ], {
			encoding: 'utf8',
		} )
	);
	assert.deepEqual( manifest.peerDependencies, {
		[ leaf.name ]: '>=3.0.0-next.0',
	} );
} );
