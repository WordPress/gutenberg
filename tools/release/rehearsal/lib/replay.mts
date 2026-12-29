import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
	isolatedEnv,
	writeGitConfig,
	writeSetupNodeUserconfig,
} from './environment.mts';
import { run } from './exec.mts';
import { startRegistry } from './registry.mts';

export async function replay( runPath, snapshotPath, name ) {
	const directory = resolve( runPath );
	const { inputs, toolchain, scenarios } = JSON.parse(
		readFileSync( join( directory, 'run.json' ), 'utf8' )
	);
	const scenario = scenarios.find( ( entry ) => entry.name === name );
	assert( scenario?.state, `No saved result for ${ name }` );
	const saved = join( directory, 'scenarios', name );
	const time = scenario.fixedTime ?? inputs.fixedTime;
	const root = mkdtempSync( join( tmpdir(), 'npm-replay-' ) );
	const token = 'rehearsal-test-token';
	const userconfig = join( root, 'setup-node', '.npmrc' );
	const registry = await startRegistry( {
		port: 0,
		stateDir: join( root, 'registry' ),
		snapshotDir: resolve( snapshotPath ),
		fixedTime: time,
		token,
		offline: true,
	} );
	try {
		writeSetupNodeUserconfig( userconfig, registry.url );
		appendFileSync( userconfig, `@wordpress:registry=${ registry.url }\n` );
		const env = isolatedEnv( {
			root,
			binDirs: [ toolchain.npm.binDir, toolchain.node.binDir ],
			userconfig,
			token,
			extra: {
				GIT_ALLOW_PROTOCOL: 'file',
				GIT_NO_LAZY_FETCH: '1',
				GIT_AUTHOR_DATE: time,
				GIT_COMMITTER_DATE: time,
				REHEARSAL_FIXED_TIME: time,
				NPM_CONFIG_REGISTRY: registry.url,
				NPM_CONFIG_AUDIT: 'false',
				NPM_CONFIG_FETCH_RETRIES: '0',
				NX_DAEMON: 'false',
			},
		} );
		writeGitConfig( env.HOME );
		const transcript = [];
		const options = {
			cwd: root,
			env,
			transcript,
			logFile: join( root, 'replay.log' ),
		};
		for ( const binary of [ 'node', 'npm' ] ) {
			const { stdout } = await run( binary, [ '--version' ], options );
			assert.equal( stdout.trim(), toolchain[ binary ].version );
		}
		return {
			root,
			registry,
			options,
			inputs,
			saved,
			scenario,
			time,
			toolchain,
		};
	} catch ( error ) {
		await registry.close();
		throw error;
	}
}
