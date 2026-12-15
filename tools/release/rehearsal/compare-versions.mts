import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from './lib/scenarios.mts';

const defaultScenarios = [
	'development',
	'stable',
	'bugfix',
	'wp-7.2',
	'wp-7.1',
	'already-tagged-head',
	'no-reachable-tag',
	'development-partial-publish-resume',
];

// Run the saved CLI in a fresh process with its installed dependencies.
const reference = String.raw`
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const [ entrypoint, configJson ] = process.argv.slice( 1 );
const config = JSON.parse( configJson );
const cliRequire = createRequire( entrypoint );
const gitModule = cliRequire.resolve( 'simple-git' );
const git = cliRequire( gitModule );
cliRequire.cache[ gitModule ].exports = {
	...git,
	simpleGit( ...args ) {
		const repo = git.simpleGit( ...args );
		repo.push = async () => {};
		return repo;
	},
};

const {
	getNpmReleasePackages,
	prepareNpmRelease,
	publishPackagesToNpm,
} = cliRequire( entrypoint );
const preparation = await prepareNpmRelease( config, {
	checkoutNpmReleaseBranchFn: async () => {},
	findPluginReleaseBranchNameFn: async () => config.pluginReleaseBranch,
	runNpmReleaseBranchSyncStepFn: async () => {},
} );
const publishCommit = await publishPackagesToNpm( config, {
	commandFn: async ( args, { cwd } ) => {
		if ( args[ 0 ] === 'ci' || args[ 0 ] === 'whoami' ) {
			return;
		}
		assert.deepEqual( args.slice( 0, 5 ), [ 'exec', '--no', '--', 'lerna', 'version' ] );
		assert( args.includes( '--no-push' ) );
		assert.equal( cwd, config.gitWorkingDirectoryPath );
		execFileSync( 'npm', args, { cwd, stdio: [ 'ignore', process.stderr, process.stderr ] } );
	},
	publishVersionedPackagesToNpmFn: async () => {},
} );

console.log( JSON.stringify( {
	releaseType: config.releaseType,
	npmReleaseBranch: config.npmReleaseBranch,
	distTag: config.distTag,
	pluginReleaseBranch: preparation.pluginReleaseBranch ?? null,
	changelogCommit: preparation.changelogCommit ?? null,
	publishCommit: publishCommit ? execFileSync( 'git', [ 'rev-parse', 'HEAD' ], {
		cwd: config.gitWorkingDirectoryPath, encoding: 'utf8',
	} ).trim() : null,
	packages: publishCommit ? (
		await getNpmReleasePackages( config.gitWorkingDirectoryPath )
	).map( ( { tagName, ...pkg } ) => ( { ...pkg, tag: tagName } ) ) : [],
} ) );
`;

type Environment = NodeJS.ProcessEnv;

function command(
	cwd: string,
	env: Environment,
	binary: string,
	args: string[],
	input?: string
) {
	try {
		return execFileSync( binary, args, {
			cwd,
			env,
			input,
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
			stdio: [ input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe' ],
		} ).trimEnd();
	} catch ( error ) {
		const { stdout, stderr } = error as {
			stdout?: string;
			stderr?: string;
		};
		throw new Error(
			[
				`${ binary } ${ args[ 0 ] } failed in ${ cwd }`,
				stdout?.slice( -4000 ),
				stderr?.slice( -6000 ),
			]
				.filter( Boolean )
				.join( '\n' ),
			{ cause: error }
		);
	}
}

function git( cwd: string, env: Environment, args: string[], input?: string ) {
	return command(
		cwd,
		env,
		'git',
		[ '--no-optional-locks', ...args ],
		input
	);
}

function refs( cwd: string, env: Environment, prefix?: string ) {
	return new Map(
		git( cwd, env, [
			'for-each-ref',
			'--format=%(refname)%09%(objectname)',
			...( prefix ? [ prefix ] : [] ),
		] )
			.split( '\n' )
			.filter( Boolean )
			.map( ( line ) => line.split( '\t' ) as [ string, string ] )
	);
}

function createCheckout(
	cwd: string,
	env: Environment,
	sourceGit: string,
	branch: string,
	head: string,
	tags: Map< string, string >
) {
	mkdirSync( cwd );
	git( cwd, env, [
		'init',
		'--quiet',
		'--template=',
		'--initial-branch',
		branch,
	] );
	const gitDir = join( cwd, '.git' );
	writeFileSync(
		join( gitDir, 'objects/info/alternates' ),
		join( sourceGit, 'objects' ) + '\n'
	);
	if ( existsSync( join( sourceGit, 'shallow' ) ) ) {
		copyFileSync( join( sourceGit, 'shallow' ), join( gitDir, 'shallow' ) );
	}
	git(
		cwd,
		env,
		[ 'update-ref', '--stdin' ],
		[
			`update HEAD ${ head }`,
			...Array.from(
				tags,
				( [ ref, sha ] ) => `create ${ ref } ${ sha }`
			),
			'',
		].join( '\n' )
	);
	git( cwd, env, [ 'read-tree', '-u', '--reset', head ] );
}

function assertCommit(
	cwd: string,
	env: Environment,
	stage: string,
	actual: string | null,
	expected: string | null
) {
	if ( actual !== expected && actual && expected ) {
		const details = ( sha: string ) =>
			git( cwd, env, [ 'show', '--no-patch', '--format=raw', sha ] );
		assert.fail(
			[
				`${ stage } commit differs`,
				`Expected:\n${ details( expected ) }`,
				`Actual:\n${ details( actual ) }`,
				git( cwd, env, [ 'diff', '--stat', expected, actual ] ),
			].join( '\n' )
		);
	}
	assert.equal( actual, expected, `${ stage } commit` );
}

type Package = { name: string; version: string; tag: string };
type Preparation = {
	releaseType: string;
	npmReleaseBranch: string;
	distTag: string;
	pluginReleaseBranch: string | null;
	changelogCommit: string | null;
	publishCommit: string | null;
	packages: Package[];
};

function checkResult(
	cwd: string,
	env: Environment,
	result: Preparation,
	expected: Preparation,
	base: string,
	initialTags: Map< string, string >,
	createdTags: Map< string, string >
) {
	assert.equal( result.releaseType, expected.releaseType, 'Release type' );
	assert.equal(
		result.npmReleaseBranch,
		expected.npmReleaseBranch,
		'Release branch'
	);
	assert.equal( result.distTag, expected.distTag, 'Dist-tag' );
	assert.equal(
		result.pluginReleaseBranch,
		expected.pluginReleaseBranch,
		'Plugin release branch'
	);
	assertCommit(
		cwd,
		env,
		'Changelog',
		result.changelogCommit,
		expected.changelogCommit
	);
	assertCommit(
		cwd,
		env,
		'Version',
		result.publishCommit,
		expected.publishCommit
	);
	const head = expected.publishCommit ?? expected.changelogCommit ?? base;
	assertCommit(
		cwd,
		env,
		'HEAD',
		git( cwd, env, [ 'rev-parse', 'HEAD' ] ),
		head
	);
	assert.equal(
		git( cwd, env, [ 'symbolic-ref', '--short', 'HEAD' ] ),
		expected.npmReleaseBranch
	);
	assert.equal(
		git( cwd, env, [ 'status', '--porcelain', '--untracked-files=all' ] ),
		''
	);
	const sortPackages = ( packages: Package[] ) =>
		packages
			.map( ( { name, version, tag } ) => ( { name, version, tag } ) )
			.sort( ( a, b ) => a.tag.localeCompare( b.tag ) );
	assert.deepEqual(
		sortPackages( result.packages ),
		sortPackages( expected.packages )
	);

	const wantedRefs = new Map( [
		[ `refs/heads/${ expected.npmReleaseBranch }`, head ],
		...initialTags,
		...createdTags,
	] );
	const actualRefs = refs( cwd, env );
	const wrong = [ ...wantedRefs ].filter(
		( [ ref, sha ] ) => actualRefs.get( ref ) !== sha
	);
	const unexpected = [ ...actualRefs.keys() ].filter(
		( ref ) => ! wantedRefs.has( ref )
	);
	assert.deepEqual(
		wrong.map( ( [ ref, sha ] ) => ( {
			ref,
			expected: sha,
			actual: actualRefs.get( ref ),
		} ) ),
		[],
		'Missing or changed refs, including annotated tag objects'
	);
	assert.deepEqual( unexpected, [], 'Unexpected refs' );
}

const [ plannerPath, runPath, ...requested ] = process.argv.slice( 2 );
assert(
	plannerPath && runPath,
	'Usage: node tools/release/rehearsal/compare-versions.mts <planner checkout> <run directory> [scenario ...]'
);
const runDirectory = resolve( runPath );
const planner = resolve( plannerPath );
const plannerEntry = join( planner, 'tools/release/prepare-versions.mts' );
const cliDirectory = join( runDirectory, 'cli' );
const cliEntry = join( cliDirectory, 'tools/release/commands/packages.js' );
const readJson = ( file: string ) => JSON.parse( readFileSync( file, 'utf8' ) );
const run = readJson( join( runDirectory, 'run.json' ) );
const names = requested.length ? requested : defaultScenarios;
const freezeClock = fileURLToPath(
	new URL( './freeze-clock.mts', import.meta.url )
);

const registry = new URL( run.inputs.registryUrl );
assert.equal(
	registry.hostname,
	'127.0.0.1',
	'Expected the rehearsal registry URL'
);

let failures = 0;
for ( const name of names ) {
	const scratch = mkdtempSync( join( tmpdir(), 'compare-versions-' ) );
	try {
		const scenario = run.scenarios.find(
			( item: { name: string } ) => item.name === name
		);
		const definition = SCENARIOS.find( ( item ) => item.name === name );
		assert(
			definition?.release && scenario?.state,
			`Missing release data for ${ name }`
		);
		const { args, releaseBranch, distTag } = definition.release;
		const releaseType = args[ 0 ].slice( 'npm-'.length );
		const time = scenario.fixedTime ?? run.inputs.fixedTime;
		const source = join(
			runDirectory,
			'scenarios',
			name,
			'step-1',
			'publish'
		);
		const home = join( scratch, 'home' );
		const tmp = join( scratch, 'tmp' );
		mkdirSync( home );
		mkdirSync( tmp );
		const env = {
			HOME: home,
			TMPDIR: tmp,
			PATH: [
				run.toolchain.npm.binDir,
				run.toolchain.node.binDir,
				join( runDirectory, 'git-wrapper' ),
				'/usr/bin',
				'/bin',
				'/usr/sbin',
				'/sbin',
			].join( delimiter ),
			TZ: 'UTC',
			LANG: 'C',
			CI: 'true',
			GIT_ALLOW_PROTOCOL: 'file',
			GIT_CONFIG_NOSYSTEM: '1',
			GIT_CONFIG_GLOBAL: '/dev/null',
			GIT_NO_LAZY_FETCH: '1',
			GIT_AUTHOR_DATE: time,
			GIT_COMMITTER_DATE: time,
			REHEARSAL_FIXED_TIME: time,
			NPM_CONFIG_OFFLINE: 'true',
			NPM_CONFIG_AUDIT: 'false',
			NPM_CONFIG_IGNORE_SCRIPTS: 'true',
			NPM_CONFIG_UPDATE_NOTIFIER: 'false',
			NPM_CONFIG_USERCONFIG: '/dev/null',
			NPM_CONFIG_GLOBALCONFIG: join( home, 'npm-globalrc' ),
			NPM_CONFIG_REGISTRY: registry.href,
			NX_DAEMON: 'false',
		};
		assert.equal(
			command( scratch, env, 'node', [ '--version' ] ),
			run.toolchain.node.version
		);
		assert.equal(
			command( scratch, env, 'npm', [ '--version' ] ),
			run.toolchain.npm.version
		);
		assert.equal(
			git( cliDirectory, env, [ 'rev-parse', 'HEAD' ] ),
			run.inputs.cliCommit
		);

		const sourceGit = git( source, env, [
			'rev-parse',
			'--absolute-git-dir',
		] );
		const { preparedCommits, tags } = scenario.state;
		assert.equal( preparedCommits.length, definition.noop ? 0 : 1 );
		const publishCommit = preparedCommits[ 0 ] ?? null;
		const startingBranch = ( scenario.branches ?? run.inputs.branches )[
			releaseBranch
		];
		const versionInput = publishCommit
			? git( source, env, [ 'rev-parse', `${ publishCommit }^` ] )
			: ( scenario.inputs?.[ releaseBranch ] ?? startingBranch );
		const changelogCommit =
			publishCommit &&
			git( source, env, [
				'show',
				'-s',
				'--format=%s',
				versionInput,
			] ) === 'Update changelog files'
				? versionInput
				: null;
		const base = changelogCommit
			? git( source, env, [ 'rev-parse', `${ changelogCommit }^` ] )
			: versionInput;
		let pluginReleaseBranch = null;
		if ( releaseType === 'next' ) {
			pluginReleaseBranch = 'trunk';
		} else if ( releaseType === 'latest' ) {
			pluginReleaseBranch =
				Object.keys( scenario.branches ?? run.inputs.branches ).find(
					( branch ) => branch.startsWith( 'release/' )
				) ?? null;
		}
		// A registry scan can publish packages outside the version commit.
		const versions = publishCommit
			? git( source, env, [
					'show',
					'-s',
					'--format=%b',
					publishCommit,
				] ).split( '\n' )
			: [];
		const expected: Preparation = {
			releaseType,
			npmReleaseBranch: releaseBranch,
			distTag,
			pluginReleaseBranch,
			changelogCommit,
			publishCommit,
			packages: versions.map( ( line ) => {
				const match = /^ - (.+)@([^@]+)$/.exec( line );
				assert( match, `Unexpected version commit entry: ${ line }` );
				const [ , pkg, version ] = match;
				return { name: pkg, version, tag: `${ pkg }@${ version }` };
			} ),
		};
		assert.deepEqual(
			expected.packages.map( ( pkg ) => pkg.tag ).sort(),
			tags.map( ( tag ) => tag.tag ).sort()
		);
		const initialTags = refs( source, env, 'refs/tags' );
		const createdTags = new Map< string, string >();
		for ( const { tag, commit, annotated, message, tagger } of tags ) {
			const ref = `refs/tags/${ tag }`;
			const sha = initialTags.get( ref );
			assert( sha, `The saved checkout is missing ${ ref }` );
			assert(
				annotated,
				`${ ref } is not an annotated tag in the saved report`
			);
			assert.equal(
				commit,
				publishCommit,
				`${ ref } targets the wrong commit in the saved report`
			);
			assert.equal(
				git( source, env, [ 'cat-file', 'tag', sha ] ),
				`object ${ commit }\ntype commit\ntag ${ tag }\ntagger ${ tagger }\n\n${ message }`
			);
			createdTags.set( ref, sha );
			initialTags.delete( ref );
		}
		const [ authorName, authorEmail, committerName, committerEmail ] = git(
			source,
			env,
			[
				'show',
				'-s',
				'--format=%an%n%ae%n%cn%n%ce',
				publishCommit ?? base,
			]
		).split( '\n' );
		Object.assign( env, {
			GIT_AUTHOR_NAME: authorName,
			GIT_AUTHOR_EMAIL: authorEmail,
			GIT_COMMITTER_NAME: committerName,
			GIT_COMMITTER_EMAIL: committerEmail,
		} );

		const lerna = join( scratch, 'lerna' );
		const replacement = join( scratch, 'replacement' );
		for ( const checkout of [ lerna, replacement ] ) {
			createCheckout(
				checkout,
				env,
				sourceGit,
				releaseBranch,
				base,
				initialTags
			);
			git( checkout, env, [ 'config', 'user.name', committerName ] );
			git( checkout, env, [ 'config', 'user.email', committerEmail ] );
			git( checkout, env, [ 'config', 'core.hooksPath', '/dev/null' ] );
		}
		const modules = join( source, 'node_modules' );
		assert(
			existsSync( join( modules, '.bin/lerna' ) ),
			'The saved publishing checkout needs its installed Lerna'
		);
		for ( const checkout of [ lerna, replacement ] ) {
			mkdirSync( join( checkout, 'node_modules/.bin' ), {
				recursive: true,
			} );
			for ( const entry of [ 'prettier', '.bin/prettier' ] ) {
				symlinkSync(
					join( modules, entry ),
					join( checkout, 'node_modules', entry )
				);
			}
		}
		symlinkSync(
			join( modules, '.bin/lerna' ),
			join( lerna, 'node_modules/.bin/lerna' )
		);
		const version = command( lerna, env, 'npm', [
			'exec',
			'--no',
			'--',
			'lerna',
			'--version',
		] );
		const referenceOutput = command( lerna, env, 'node', [
			'--import',
			freezeClock,
			'--input-type=module',
			'-e',
			reference,
			cliEntry,
			JSON.stringify( {
				releaseType,
				distTag,
				npmReleaseBranch: releaseBranch,
				pluginReleaseBranch,
				gitWorkingDirectoryPath: lerna,
				interactive: false,
				minimumVersionBump: args.includes( '--semver' )
					? args[ args.indexOf( '--semver' ) + 1 ]
					: 'patch',
			} ),
		] );
		const original: Preparation = JSON.parse(
			referenceOutput.split( '\n' ).at( -1 )!
		);
		checkResult(
			lerna,
			env,
			original,
			expected,
			base,
			initialTags,
			createdTags
		);
		console.log(
			`${ name } matches the saved run with Lerna ${ version }`
		);

		const replacementHome = join( scratch, 'replacement-home' );
		const replacementTmp = join( scratch, 'replacement-tmp' );
		mkdirSync( replacementHome );
		mkdirSync( replacementTmp );
		const replacementEnv = {
			...env,
			HOME: replacementHome,
			TMPDIR: replacementTmp,
			NPM_CONFIG_GLOBALCONFIG: join( replacementHome, 'npm-globalrc' ),
		};
		const proposed: Preparation = JSON.parse(
			command( replacement, replacementEnv, 'node', [
				plannerEntry,
				replacement,
				releaseType,
				...args.slice( 1 ),
				'--time',
				time,
			] )
		);
		const records = join( replacement, '.git/prepare-versions' );
		const files = readdirSync( records );
		assert.equal( files.length, 1, 'Expected one local release record' );
		assert.deepEqual( readJson( join( records, files[ 0 ] ) ), proposed );
		checkResult(
			replacement,
			env,
			proposed,
			original,
			base,
			initialTags,
			createdTags
		);
		console.log(
			`${ name } matches the replacement at ${ base.slice( 0, 11 ) } (${ proposed.packages.length } packages)`
		);
	} catch ( error ) {
		console.error( name, error instanceof Error ? error.message : error );
		failures++;
	} finally {
		rmSync( scratch, { recursive: true, force: true } );
	}
}

if ( failures ) {
	process.exitCode = 1;
}
