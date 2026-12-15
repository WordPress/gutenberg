import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { collectState, contractChecks } from './lib/collect.mts';
import { run } from './lib/exec.mts';
import {
	checkoutLikeActions,
	createRemote,
	git,
	listRefs,
	readPushLog,
	setPushRules,
} from './lib/git-remote.mts';
import { replay } from './lib/replay.mts';
import { SCENARIOS } from './lib/scenarios.mts';

const cases = {
	'lerna-bugfix': 'partial-publish-resume',
	'lerna-next': 'development-partial-publish-resume',
	bugfix: 'bugfix',
	next: 'development',
	stable: 'stable',
	'wp-7.2': 'wp-7.2',
	'wp-7.1': 'wp-7.1',
	empty: 'already-tagged-head',
	cancel: 'bugfix',
	'legacy-cleanup': 'interrupted-cleanup',
};
const [ implementation, baseline, snapshot, ...requested ] =
	process.argv.slice( 2 );
assert(
	implementation && baseline && snapshot,
	'Usage: node rehearse-publication.mts <implementation> <saved run> <snapshot> [case ...]'
);
const tools = resolve( implementation, 'tools/release' );
const reference = resolve( baseline, 'cli' );
const freeze = new URL( './freeze-clock.mts', import.meta.url ).href;

async function rehearse( name, context ) {
	const {
		root,
		registry,
		options,
		inputs,
		saved,
		scenario,
		time,
		toolchain,
	} = context;
	const { env, transcript } = options;
	const { release } = SCENARIOS.find(
		( entry ) => entry.name === scenario.name
	);
	const { args, releaseBranch, distTag } = release;
	const route = args[ 0 ].slice( 4 );
	const wp = route === 'wp' ? args.slice( 1 ) : [];
	const [ commit = null ] = scenario.state.preparedCommits;
	const lerna = name.startsWith( 'lerna-' );
	const remoteDir = join( root, 'remote.git' );
	const sourceRepo = join( saved, 'remote.git' );
	const branches = {
		...( scenario.branches ?? inputs.branches ),
		...scenario.inputs,
	};
	const original = { cwd: sourceRepo, env };
	if ( ! lerna && commit ) {
		const subject = await git(
			[ 'show', '-s', '--format=%s', commit + '^' ],
			original
		);
		branches[ releaseBranch ] = await git(
			[
				'rev-parse',
				commit + ( subject === 'Update changelog files' ? '^^' : '^' ),
			],
			original
		);
	}
	await createRemote( {
		dir: remoteDir,
		sourceRepo,
		branches,
		includeTags: false,
		asOf: time,
		nodePath: join( toolchain.node.binDir, 'node' ),
		env,
	} );
	const remote = { cwd: remoteDir, env };
	const added = new Set(
		scenario.state.tags.map( ( { tag } ) => 'refs/tags/' + tag )
	);
	const tags = await git(
		[ 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/tags' ],
		original
	);
	const previous = tags
		.split( '\n' )
		.filter( ( line ) => line && ! added.has( line.split( ' ' )[ 0 ] ) );
	await git( [ 'update-ref', '--stdin' ], {
		...remote,
		input: previous.map( ( line ) => 'create ' + line + '\n' ).join( '' ),
	} );
	const before = await listRefs( remoteDir, env );
	const steps = [];
	const prepared = () =>
		git(
			[
				'for-each-ref',
				'--format=%(refname) %(objectname)',
				'refs/npm-release',
			],
			remote
		);
	const checkout = async ( label, checkoutOptions = release.checkout ) => {
		const dir = join( root, label );
		await checkoutLikeActions( {
			remoteDir,
			dir,
			...checkoutOptions,
			env,
			logFile: options.logFile,
			transcript,
		} );
		return dir;
	};

	const execute = async (
		label,
		cwd,
		command,
		expectSuccess,
		expectedUploads
	) => {
		const start = registry.uploads.length;
		const reads = registry.requests.length;
		const pushes = readPushLog( remoteDir ).length;
		const result = await run( 'node', command, {
			...options,
			cwd,
			check: false,
			env: {
				...env,
				PATH: [ resolve( baseline, 'git-wrapper' ), env.PATH ].join(
					delimiter
				),
			},
		} );
		const changes = readPushLog( remoteDir ).slice( pushes );
		const step = {
			label,
			code: result.code,
			uploads: registry.uploads.length - start,
			requests: registry.requests.length - reads,
			rejected: [
				...new Set(
					changes
						.map( ( change ) => change.rejectedBy )
						.filter( Boolean )
				),
			],
			pushes: changes.length,
		};
		console.log( name, step );
		steps.push( step );
		assert.equal( result.signal, null );
		assert.equal(
			result.code === 0,
			expectSuccess,
			result.stderr.slice( -1500 )
		);
		assert.equal( step.uploads, expectedUploads );
		assert.deepEqual(
			registry.requests.filter( ( req ) => req.error ),
			[]
		);
		return step;
	};
	const publish = async (
		label,
		expectedUploads,
		success = true,
		extra = [],
		dir = null
	) =>
		execute(
			label,
			tools,
			[
				'publish-packages.mts',
				dir ?? ( await checkout( label ) ),
				route,
				...wp,
				...extra,
			],
			success,
			expectedUploads
		);
	const reject = async ( scenarioName, uploads ) => {
		const rules = SCENARIOS.find( ( item ) => item.name === scenarioName )
			.steps[ 0 ].pushRules;
		setPushRules( remoteDir, rules );
		const step = await publish( scenarioName, uploads, false );
		assert.deepEqual( step.rejected, [ rules[ 0 ].name ] );
		assert( await prepared() );
		setPushRules( remoteDir, [] );
	};
	const total = added.size;
	const partial = lerna || name === 'bugfix' || name === 'next';
	const cancelled = name === 'cancel';
	if ( lerna ) {
		const dir = await checkout( 'lerna' );
		assert.equal(
			await git( [ 'rev-parse', 'HEAD' ], { cwd: reference, env } ),
			inputs.cliCommit
		);
		registry.setFaults( [ { action: 'fail', after: 10 } ] );
		await execute(
			'lerna',
			reference,
			[
				'--import',
				freeze,
				'tools/release/cli.js',
				...args,
				'--ci',
				'--repository-path',
				dir,
			],
			false,
			10
		);
	} else if ( name === 'legacy-cleanup' ) {
		// The rejected deletion left the prepared refs and both unmarked backports.
		const retained = await listRefs( sourceRepo, env );
		const updates = [ ...retained ].filter(
			( [ ref ] ) => ! ref.startsWith( 'refs/tags/' ) || added.has( ref )
		);
		await git( [ 'update-ref', '--stdin' ], {
			...remote,
			input: updates
				.map(
					( [ ref, value ] ) =>
						'update ' + ref + ' ' + value.object + '\n'
				)
				.join( '' ),
		} );
		assert( await prepared() );
		const step = await publish( 'cleanup', 0 );
		assert.equal( step.requests, 0 );
		assert.equal( await prepared(), '' );
		assert.deepEqual(
			[ ...( await listRefs( remoteDir, env ) ) ],
			[ ...retained ].filter(
				( [ ref ] ) => ! ref.startsWith( 'refs/npm-release/' )
			)
		);
	} else {
		const cwd = await checkout( 'initial', {
			ref: releaseBranch,
			depth: 999,
		} );
		await git(
			[
				'fetch',
				'origin',
				'refs/heads/' +
					releaseBranch +
					':refs/remotes/origin/' +
					releaseBranch,
			],
			{ cwd, env }
		);
		const result = await run(
			'node',
			[
				join( tools, 'prepare-versions.mts' ),
				cwd,
				route,
				...args.slice( 1 ),
				'--time',
				time,
			],
			{ ...options, cwd }
		);
		const record = JSON.parse( result.stdout );
		assert.equal( record.publishCommit, commit );
		assert.equal( record.packages.length, total );
		const directory = join( cwd, '.git/prepare-versions' );
		const files = readdirSync( directory );
		assert.equal( files.length, 1 );
		const rules =
			name === 'stable'
				? SCENARIOS.find(
						( item ) => item.name === 'interrupted-backport'
					).steps[ 0 ].pushRules
				: [];
		setPushRules( remoteDir, rules );
		if ( partial || cancelled ) {
			registry.setFaults(
				cancelled
					? [ { action: 'fail' } ]
					: [
							{ action: 'drop', after: 5, times: 1 },
							{ action: 'fail', after: 10 },
						]
			);
		}
		const attempted = partial ? 10 : total;
		const initial = await publish(
			'initial',
			cancelled ? 0 : attempted,
			! partial && ! cancelled && ! rules.length,
			[ '--record', join( directory, files[ 0 ] ) ],
			cwd
		);
		if ( rules.length ) {
			assert.deepEqual( initial.rejected, [ rules[ 0 ].name ] );
			setPushRules( remoteDir, [] );
			await publish( 'resume-backport', 0 );
		}
		if ( partial ) {
			assert( registry.uploads[ 5 ].responseDropped );
			const dropped = registry.requests.findIndex(
				( entry ) => entry.fault === 'drop'
			);
			const next = registry.requests.slice( dropped + 1 );
			const firstWrite = next.findIndex(
				( entry ) => entry.method === 'PUT'
			);
			assert(
				firstWrite > 0 &&
					next
						.slice( 0, firstWrite )
						.some(
							( entry ) =>
								entry.method === 'GET' &&
								decodeURIComponent( entry.path ) ===
									'/' + registry.uploads[ 5 ].name
						)
			);
		}
		if ( cancelled ) {
			assert(
				registry.requests.some( ( entry ) => entry.fault === 'fail' )
			);
			assert( await prepared() );
			registry.setFaults( [] );
			await publish( 'cancel', 0, true, [ '--cancel' ] );
		}
	}
	registry.setFaults( [] );
	if ( partial ) {
		const originalRefs = await prepared();
		assert( originalRefs.includes( '/commit ' + commit ) );
		const refused = await publish( 'refuse-cancel', 0, false, [
			'--cancel',
		] );
		assert.equal( refused.pushes, 0 );
		assert.equal( await prepared(), originalRefs );
		if ( name === 'bugfix' ) {
			await reject( 'git-metadata-branch', total - 10 );
			await reject( 'git-metadata-tags', 0 );
			await reject( 'interrupted-cleanup', 0 );
			const doc = await registry.getPackument(
				registry.uploads[ 0 ].name
			);
			const tag = doc[ 'dist-tags' ][ distTag ];
			delete doc[ 'dist-tags' ][ distTag ];
			const step = await publish( 'cleanup', 0 );
			assert.equal( step.requests, 0 );
			doc[ 'dist-tags' ][ distTag ] = tag;
		} else {
			await publish( 'resume', total - 10 );
		}
	}
	const after = await listRefs( remoteDir, env );
	assert.equal( await prepared(), '' );
	if ( cancelled || ! commit ) {
		assert.equal( registry.uploads.length, 0 );
		assert.deepEqual( after, before );
	} else {
		const state = await collectState( {
			remoteDir,
			before,
			after,
			registry,
			registryDir: join( root, 'registry' ),
			scenarioDir: root,
			env,
		} );
		if ( name !== 'legacy-cleanup' ) {
			const checks = await contractChecks( {
				state,
				release,
				remoteDir,
				env,
				pluginReleaseBranch: inputs.pluginReleaseBranch,
			} );
			assert.deepEqual(
				checks.filter( ( item ) => ! item.pass ),
				[]
			);
			assert.equal( state.uploads.length, total );
			assert(
				state.uploads.every( ( item ) => item.access === 'public' )
			);
			assert.deepEqual( state.tags, scenario.state.tags );
			assert.deepEqual( state.preparedCommits, [ commit ] );
		}
		for ( const branch of [ 'trunk', inputs.pluginReleaseBranch ] ) {
			const expected = scenario.state.branchCommits[ branch ];
			if ( expected?.length ) {
				assert.deepEqual(
					state.branchCommits[ branch ].map( ( item ) => item.tree ),
					expected.map( ( item ) => item.tree )
				);
			}
		}
		writeFileSync(
			join( root, 'state.json' ),
			JSON.stringify( state, null, 2 )
		);
	}
	writeFileSync(
		join( root, 'results.json' ),
		JSON.stringify(
			{
				name,
				commit,
				steps,
				time,
				transcript,
				uploads: registry.uploads,
				requests: registry.requests,
				pushes: readPushLog( remoteDir ),
			},
			null,
			2
		)
	);
	console.log( name, 'passed', root );
}

for ( const name of requested.length ? requested : Object.keys( cases ) ) {
	assert( Object.hasOwn( cases, name ), 'Unknown case ' + name );
	const context = await replay( baseline, snapshot, cases[ name ] );
	console.log( name, context.root );
	try {
		await rehearse( name, context );
	} finally {
		await context.registry.close();
	}
}
