import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './lib/exec.mts';
import { git } from './lib/git-remote.mts';
import { replay } from './lib/replay.mts';

const [ savedRun, snapshot ] = process.argv.slice( 2 );
assert(
	savedRun && snapshot,
	'Usage: node resume-installs.mts <run> <snapshot>'
);
const { root, registry, options, saved, scenario } = await replay(
	savedRun,
	snapshot,
	'development-partial-publish-resume'
);
console.log( root );
try {
	const [ commit ] = scenario.state.preparedCommits;
	assert.match( commit, /^[a-f0-9]{40}$/ );
	const results = [];
	for ( const legacy of [ false, true ] ) {
		const cwd = join( root, legacy ? 'legacy' : 'default' );
		await git(
			[
				'clone',
				'--shared',
				'--no-checkout',
				'--template=',
				join( saved, 'step-1', 'publish' ),
				cwd,
			],
			options
		);
		const local = { ...options, cwd };
		await git( [ 'remote', 'remove', 'origin' ], local );
		await git( [ 'checkout', '--detach', commit ], local );
		const start = registry.requests.length;
		const result = await run(
			'npm',
			[ 'ci', ...( legacy ? [ '--legacy-peer-deps' ] : [] ) ],
			{ ...local, check: false }
		);
		const misses = registry.requests
			.slice( start )
			.filter( ( request ) => request.error );
		assert.deepEqual( misses, [], 'Incomplete snapshot' );
		await git( [ 'diff', '--exit-code', 'HEAD' ], local );
		const installed = existsSync( join( cwd, 'node_modules/.bin/lerna' ) );
		const summary = { commit, legacy, code: result.code, installed };
		results.push( summary );
		console.log( summary );
		if ( result.code !== 0 ) {
			console.error( result.stderr.slice( -2000 ) );
		}
	}
	assert.equal( registry.uploads.length, 0 );
	writeFileSync(
		join( root, 'results.json' ),
		JSON.stringify( { results, transcript: options.transcript }, null, 2 )
	);
	assert( results[ 1 ].code === 0 && results[ 1 ].installed );
} finally {
	await registry.close();
}
