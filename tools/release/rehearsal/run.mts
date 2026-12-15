#!/usr/bin/env node
/**
 * Runs npm release rehearsals against a local registry and Git remote.
 *
 * See README.md in this directory.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { collectState, contractChecks } from './lib/collect.mts';
import { CONSUMER_PACKAGES, checkConsumer } from './lib/consumer.mts';
import {
	findExecutable,
	installNode,
	installNpm,
	isolatedEnv,
	writeGitConfig,
	writeSetupNodeUserconfig,
} from './lib/environment.mts';
import { run } from './lib/exec.mts';
import {
	checkoutLikeActions,
	commitToRemoteBranch,
	createRemote,
	git,
	listRefs,
	listPublicPackageNames,
	readPushLog,
	setPushRules,
} from './lib/git-remote.mts';
import { startRegistry } from './lib/registry.mts';
import { renderReport } from './lib/report.mts';
import { SCENARIOS } from './lib/scenarios.mts';

const HARNESS_DIR = path.dirname( fileURLToPath( import.meta.url ) );
const FREEZE_CLOCK = pathToFileURL(
	path.join( HARNESS_DIR, 'freeze-clock.mts' )
).href;
const DEFAULT_BRANCHES = [
	'trunk',
	'wp/next',
	'wp/latest',
	'wp/7.2',
	'wp/7.1',
];
const TOKEN = 'rehearsal-test-token';

const { values: options } = parseArgs( {
	options: {
		scenario: { type: 'string', multiple: true },
		ref: { type: 'string', multiple: true },
		'cli-ref': { type: 'string', default: 'HEAD' },
		'source-repo': { type: 'string' },
		time: { type: 'string' },
		root: { type: 'string' },
		'run-id': { type: 'string' },
		port: { type: 'string', default: '48730' },
		offline: { type: 'boolean', default: false },
		list: { type: 'boolean', default: false },
		help: { type: 'boolean', default: false },
	},
} );

if ( options.help ) {
	process.stdout.write(
		fs
			.readFileSync( path.join( HARNESS_DIR, 'README.md' ), 'utf8' )
			.split( '\n## ' )[ 1 ]
			.replace( /^/, '## ' ) + '\n'
	);
	process.exit( 0 );
}
if ( options.list ) {
	for ( const scenario of SCENARIOS ) {
		process.stdout.write( `${ scenario.name }: ${ scenario.summary }\n` );
	}
	process.exit( 0 );
}

const log = ( message ) =>
	process.stderr.write(
		`[rehearsal ${ new Date().toISOString() }] ${ message }\n`
	);

const hostRead = { env: process.env };
const sourceRepo = path.resolve(
	options[ 'source-repo' ] ??
		( await git( [ 'rev-parse', '--show-toplevel' ], {
			...hostRead,
			cwd: HARNESS_DIR,
		} ) )
);
const readSource = ( args ) => git( args, { ...hostRead, cwd: sourceRepo } );

const selected = options.scenario?.flatMap( ( value ) => value.split( ',' ) );
const unknown = selected?.filter(
	( name ) => ! SCENARIOS.some( ( scenario ) => scenario.name === name )
);
if ( unknown?.length ) {
	throw new Error( `Unknown scenarios: ${ unknown.join( ', ' ) }` );
}
const scenarios = selected
	? SCENARIOS.filter( ( scenario ) => selected.includes( scenario.name ) )
	: SCENARIOS;

/**
 * Resolves branch specs to commits and adds the plugin release branch that
 * trunk's version names.
 *
 * @param {Object<string, string>} specs Branch name to ref.
 *
 * @return {Promise<{branches: Object<string, string>, pluginReleaseBranch: string}>} Commits.
 */
async function resolveBranches( specs ) {
	const resolved = {};
	for ( const [ branch, ref ] of Object.entries( specs ) ) {
		resolved[ branch ] = await readSource( [
			'rev-parse',
			'--verify',
			`${ ref }^{commit}`,
		] );
	}
	const { version } = JSON.parse(
		await readSource( [ 'show', `${ resolved.trunk }:package.json` ] )
	);
	const [ major, minor ] = version.split( '.' );
	const releaseBranch = `release/${ major }.${ minor }`;
	resolved[ releaseBranch ] ??= await readSource( [
		'rev-parse',
		'--verify',
		`origin/${ releaseBranch }^{commit}`,
	] );
	return { branches: resolved, pluginReleaseBranch: releaseBranch };
}

// Resolve source inputs to commits.
const branchSpecs = Object.fromEntries(
	DEFAULT_BRANCHES.map( ( branch ) => [ branch, `origin/${ branch }` ] )
);
for ( const spec of options.ref ?? [] ) {
	const [ branch, ref ] = spec.split( '=' );
	branchSpecs[ branch ] = ref;
}
const { branches, pluginReleaseBranch } = await resolveBranches( branchSpecs );
const cliCommit = await readSource( [
	'rev-parse',
	'--verify',
	`${ options[ 'cli-ref' ] }^{commit}`,
] );
const cliDescription = await readSource( [
	'log',
	'-1',
	'--format=%s',
	cliCommit,
] );

let fixedTime = options.time;
if ( ! fixedTime ) {
	let latest = 0;
	for ( const sha of Object.values( branches ) ) {
		latest = Math.max(
			latest,
			Number( await readSource( [ 'show', '-s', '--format=%ct', sha ] ) )
		);
	}
	// The next whole hour after the newest input commit.
	fixedTime = new Date( ( Math.floor( latest / 3600 ) + 1 ) * 3600 * 1000 )
		.toISOString()
		.replace( '.000Z', 'Z' );
}
const tagList = await readSource( [
	'for-each-ref',
	'--format=%(objectname) %(refname)',
	'refs/tags',
] );

const root = path.resolve(
	options.root ?? path.join( os.tmpdir(), 'gutenberg-npm-release-rehearsal' )
);
const runId =
	options[ 'run-id' ] ??
	new Date().toISOString().replace( /[-:]/g, '' ).replace( /\..*/, '' );
const runDir = path.join( root, 'runs', runId );
const snapshotDir = path.join( root, 'snapshot' );
if ( fs.existsSync( runDir ) ) {
	throw new Error( `${ runDir } already exists. Pass another --run-id.` );
}
fs.mkdirSync( runDir, { recursive: true } );
const logFile = path.join( runDir, 'harness.log' );
const transcript = [];
const port = Number( options.port );
const registryUrl = `http://127.0.0.1:${ port }/`;
const userconfig = path.join( runDir, 'setup-node', '.npmrc' );
writeSetupNodeUserconfig( userconfig, registryUrl );

log( `Run directory: ${ runDir }` );
log( `Fixed time: ${ fixedTime }; CLI commit ${ cliCommit }` );

const record = {
	runId,
	harnessCommit: await readSource( [ 'rev-parse', 'HEAD' ] ),
	inputs: {
		fixedTime,
		cliCommit,
		cliDescription,
		branches,
		pluginReleaseBranch,
		sourceTagCount: tagList.split( '\n' ).filter( Boolean ).length,
		sourceTagListSha256: crypto
			.createHash( 'sha256' )
			.update( tagList )
			.digest( 'hex' ),
		registryUrl,
	},
	toolchain: {},
	scenarios: [],
	transcript,
};
const writeRecord = () => {
	fs.writeFileSync(
		path.join( runDir, 'run.json' ),
		JSON.stringify( record, null, '\t' )
	);
	fs.writeFileSync(
		path.join( runDir, 'report.md' ),
		renderReport( record )
	);
};

// Toolchain and CLI checkout.
let env = isolatedEnv( {
	root: runDir,
	binDirs: [],
	userconfig,
	token: TOKEN,
} );
writeGitConfig( env.HOME );
const cliDir = path.join( runDir, 'cli' );
await git(
	[ 'clone', '--quiet', '--shared', '--no-checkout', sourceRepo, cliDir ],
	{ cwd: runDir, env, logFile, transcript }
);
await git( [ 'checkout', '--quiet', '--detach', cliCommit ], {
	cwd: cliDir,
	env,
	logFile,
	transcript,
} );
const node = await installNode( {
	series: fs.readFileSync( path.join( cliDir, '.nvmrc' ), 'utf8' ),
	fixedTime,
	cacheDir: path.join( root, 'toolchain' ),
	env,
} );
log( `Node.js ${ node.version }` );
const nodePath = path.join( node.binDir, 'node' );
env = isolatedEnv( {
	root: runDir,
	binDirs: [ node.binDir ],
	userconfig,
	token: TOKEN,
} );

let registry = await startRegistry( {
	port,
	stateDir: path.join( runDir, 'bootstrap-registry' ),
	snapshotDir,
	fixedTime,
	token: TOKEN,
	offline: options.offline,
} );
try {
	const npm = await installNpm( {
		packageJson: path.join( cliDir, 'package.json' ),
		nodeBinDir: node.binDir,
		prefix: path.join( runDir, 'toolchain', 'npm' ),
		cwd: path.join( runDir, 'toolchain', 'npm-install' ),
		env,
		logFile,
		transcript,
	} );
	log( `npm ${ npm.version }` );
	env = isolatedEnv( {
		root: runDir,
		binDirs: [ npm.binDir, node.binDir ],
		userconfig,
		token: TOKEN,
	} );
	log( 'Installing the CLI checkout.' );
	await run( 'npm', [ 'ci' ], { cwd: cliDir, env, logFile, transcript } );
	record.toolchain = {
		node,
		npm,
		git: await git( [ '--version' ], { cwd: runDir, env } ),
		platform: `${ process.platform }-${ process.arch }`,
	};
} finally {
	await registry.close();
}
writeRecord();

/*
 * simple-git does not pass GIT_AUTHOR_DATE or GIT_COMMITTER_DATE to Git, so
 * the CLI's commits would carry the real time. This wrapper, first on the
 * CLI's PATH, sets both from REHEARSAL_FIXED_TIME.
 */
const gitWrapperDir = path.join( runDir, 'git-wrapper' );
fs.mkdirSync( gitWrapperDir, { recursive: true } );
fs.writeFileSync(
	path.join( gitWrapperDir, 'git' ),
	[
		'#!/bin/sh',
		'if [ -n "$REHEARSAL_FIXED_TIME" ]; then',
		'\tGIT_AUTHOR_DATE="$REHEARSAL_FIXED_TIME"',
		'\tGIT_COMMITTER_DATE="$REHEARSAL_FIXED_TIME"',
		'\texport GIT_AUTHOR_DATE GIT_COMMITTER_DATE',
		'fi',
		`exec "${ findExecutable( 'git' ) }" "$@"`,
		'',
	].join( '\n' ),
	{ mode: 0o755 }
);

for ( const scenario of scenarios ) {
	if ( scenario.unsupported ) {
		record.scenarios.push( {
			name: scenario.name,
			summary: scenario.summary,
			route: scenario.release.route,
			unsupported: scenario.unsupported,
		} );
		writeRecord();
		continue;
	}
	log( `Scenario ${ scenario.name }` );
	const started = Date.now();
	const scenarioDir = path.join( runDir, 'scenarios', scenario.name );
	const registryDir = path.join( scenarioDir, 'registry' );
	const remoteDir = path.join( scenarioDir, 'remote.git' );
	fs.mkdirSync( scenarioDir, { recursive: true } );
	const entry = {
		name: scenario.name,
		summary: scenario.summary,
		route: scenario.release.route,
	};
	record.scenarios.push( entry );
	const scenarioTime = scenario.time ?? fixedTime;
	const scenarioSource = scenario.refs
		? await resolveBranches( { ...branchSpecs, ...scenario.refs } )
		: { branches, pluginReleaseBranch };
	if ( scenario.time ) {
		entry.fixedTime = scenarioTime;
	}
	if ( scenario.refs ) {
		entry.branches = scenarioSource.branches;
	}
	registry = await startRegistry( {
		port,
		stateDir: registryDir,
		snapshotDir,
		fixedTime: scenarioTime,
		token: TOKEN,
		offline: options.offline,
	} );
	try {
		await createRemote( {
			dir: remoteDir,
			sourceRepo,
			branches: scenarioSource.branches,
			includeTags: ! scenario.noTags,
			asOf: scenarioTime,
			nodePath,
			env,
		} );
		entry.inputs = scenario.input
			? await scenario.input( {
					commit: ( commitOptions ) =>
						commitToRemoteBranch( {
							...commitOptions,
							dir: remoteDir,
							date: scenarioTime,
							env,
							tmpDir: env.TMPDIR,
						} ),
				} )
			: {};
		entry.seeded = scenario.seed
			? await scenario.seed( {
					registry,
					inputs: entry.inputs,
					readSourceJSON: async ( sha, file ) =>
						JSON.parse(
							await git(
								[
									'--git-dir',
									remoteDir,
									'show',
									`${ sha }:${ file }`,
								],
								{ cwd: remoteDir, env }
							)
						),
				} )
			: null;
		const before = await listRefs( remoteDir, env );
		entry.steps = [];
		for ( const [ index, step ] of scenario.steps.entries() ) {
			const label = step.label ?? 'release';
			const previous = entry.steps.at( -1 );
			if ( step.onlyIfPreviousFailed && previous?.code === 0 ) {
				entry.steps.push( {
					label,
					expect: step.expect,
					skipped: true,
				} );
				continue;
			}
			log( `  step ${ index + 1 }: ${ label }` );
			const stepDir = path.join( scenarioDir, `step-${ index + 1 }` );
			const publishDir = path.join( stepDir, 'publish' );
			registry.setFaults( step.faults ?? [] );
			setPushRules( remoteDir, step.pushRules ?? [] );
			const uploadsBefore = registry.uploads.length;
			const pushesBefore = readPushLog( remoteDir ).length;
			await checkoutLikeActions( {
				remoteDir,
				dir: publishDir,
				...scenario.release.checkout,
				env,
				logFile: path.join( stepDir, 'checkout.log' ),
				transcript,
			} );
			const cliLog = path.join( stepDir, 'cli.log' );
			const result = await run(
				nodePath,
				[
					'--import',
					FREEZE_CLOCK,
					'tools/release/cli.js',
					...scenario.release.args,
					'--ci',
					'--repository-path',
					publishDir,
				],
				{
					cwd: cliDir,
					env: {
						...env,
						PATH: `${ gitWrapperDir }${ path.delimiter }${ env.PATH }`,
						REHEARSAL_FIXED_TIME: scenarioTime,
						GIT_AUTHOR_DATE: scenarioTime,
						GIT_COMMITTER_DATE: scenarioTime,
					},
					logFile: cliLog,
					check: false,
					transcript,
				}
			);
			const stepRecord = {
				label,
				expect: step.expect,
				code: result.code,
				signal: result.signal,
				durationMs: result.durationMs,
				log: path.relative( runDir, cliLog ),
				uploads: registry.uploads
					.slice( uploadsBefore )
					.map( ( { name, version, responseDropped } ) => ( {
						name,
						version,
						...( responseDropped && { responseDropped } ),
					} ) ),
				pushes: readPushLog( remoteDir ).slice( pushesBefore ),
			};
			if ( result.code !== 0 ) {
				stepRecord.errorTail = fs
					.readFileSync( cliLog, 'utf8' )
					.trimEnd()
					.split( '\n' )
					.slice( -25 )
					.join( '\n' );
			}
			entry.steps.push( stepRecord );
			log( `  step ${ index + 1 } exited ${ result.code }` );
		}
		registry.setFaults( [] );
		setPushRules( remoteDir, [] );
		const after = await listRefs( remoteDir, env );
		entry.state = await collectState( {
			remoteDir,
			before,
			after,
			registry,
			registryDir,
			scenarioDir,
			env,
		} );
		entry.checks = entry.steps.map( ( step, index ) => ( {
			name: `step ${ index + 1 } ${
				step.expect === 'any' ? 'runs' : `ends in ${ step.expect }`
			}`,
			pass:
				step.skipped ||
				step.expect === 'any' ||
				( step.expect === 'success' ) === ( step.code === 0 ),
		} ) );
		const executed = entry.steps.filter( ( step ) => ! step.skipped );
		const succeeded = executed.at( -1 )?.code === 0;
		if ( succeeded && ! scenario.noop ) {
			entry.checks.push(
				...( await contractChecks( {
					state: entry.state,
					release: scenario.release,
					remoteDir,
					env,
					pluginReleaseBranch: scenarioSource.pluginReleaseBranch,
				} ) )
			);
		}
		entry.checks.push(
			...(
				( await scenario.checks?.( {
					...entry.state,
					before,
					steps: entry.steps,
					seeded: entry.seeded,
					readPublicPackageNames: () =>
						listPublicPackageNames(
							remoteDir,
							before.get(
								`refs/heads/${ scenario.release.releaseBranch }`
							).commit,
							env
						),
				} ) ) ?? []
			).map( ( check ) => ( { ...check, pass: Boolean( check.pass ) } ) )
		);
		for ( const [ kind, sha ] of Object.entries(
			scenario.replayOf ?? {}
		) ) {
			const subject =
				kind === 'versionCommit'
					? 'chore(release): publish'
					: 'Update changelog files';
			const rehearsed = entry.state.branchCommits[
				scenario.release.releaseBranch
			]?.find( ( commit ) => commit.message.startsWith( subject ) );
			const expectedTree = await git(
				[ '--git-dir', remoteDir, 'rev-parse', `${ sha }^{tree}` ],
				{ cwd: remoteDir, env }
			);
			entry.checks.push( {
				name: `the "${ subject }" commit has the same tree as ${ sha.slice(
					0,
					12
				) } from the real release`,
				pass: rehearsed?.tree === expectedTree,
				...( rehearsed?.tree !== expectedTree && {
					detail: rehearsed
						? `tree ${ rehearsed.tree.slice( 0, 12 ) }, expected ${ expectedTree.slice( 0, 12 ) }`
						: 'no such commit',
				} ),
			} );
		}
		entry.consumers = [];
		if ( scenario.consumers && succeeded ) {
			for ( const name of CONSUMER_PACKAGES ) {
				const upload = entry.state.uploads.find(
					( u ) => u.name === name
				);
				if ( ! upload ) {
					continue;
				}
				log( `  consumer ${ name }@${ upload.version }` );
				entry.consumers.push(
					await checkConsumer( {
						dir: path.join(
							scenarioDir,
							'consumers',
							name.replace( '/', '__' )
						),
						name,
						version: upload.version,
						nodePath,
						env,
						logFile: path.join( scenarioDir, 'consumers.log' ),
					} )
				);
			}
		}
	} catch ( error ) {
		entry.error = error.stack;
		log( `  harness error: ${ error.message }` );
	} finally {
		entry.durationMs = Date.now() - started;
		await registry.close();
		writeRecord();
	}
}

// Fingerprint the snapshot so later comparisons can confirm they read the same data.
const snapshotFiles = [];
const walk = ( dir ) => {
	for ( const item of fs.readdirSync( dir, { withFileTypes: true } ) ) {
		const full = path.join( dir, item.name );
		if ( item.isDirectory() ) {
			walk( full );
		} else {
			snapshotFiles.push(
				`${ path.relative( snapshotDir, full ) } ${ fs.statSync( full ).size }`
			);
		}
	}
};
if ( fs.existsSync( snapshotDir ) ) {
	walk( snapshotDir );
}
record.snapshot = {
	dir: snapshotDir,
	files: snapshotFiles.length,
	listingSha256: crypto
		.createHash( 'sha256' )
		.update( snapshotFiles.sort().join( '\n' ) )
		.digest( 'hex' ),
};
writeRecord();
log( `Report: ${ path.join( runDir, 'report.md' ) }` );
