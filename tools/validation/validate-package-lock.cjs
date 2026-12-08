#!/usr/bin/env node
'use strict';

// Fails when `package-lock.json` does not satisfy the dependency ranges of
// every `package.json` in the repository.
const path = require( 'path' );
const { spawnSync } = require( 'child_process' );

const npmExecPath = process.env.npm_execpath;
const result = spawnSync(
	npmExecPath ? process.execPath : 'npm',
	[
		...( npmExecPath ? [ npmExecPath ] : [] ),
		'ls',
		'--all',
		'--package-lock-only',
	],
	{
		cwd: path.resolve( __dirname, '../..' ),
		// npm prints the tree on stdout and the missing and invalid entries on stderr.
		stdio: [ 'ignore', 'ignore', 'inherit' ],
		shell: ! npmExecPath && process.platform === 'win32',
	}
);

if ( result.error ) {
	throw result.error;
}

if ( result.status !== 0 ) {
	console.error( `
package-lock.json does not satisfy the dependency ranges reported above.

To fix, run \`npm update <package> --package-lock-only --ignore-scripts\` for
each missing or invalid package, or for the package that requires it, until
\`npm ls --all --package-lock-only\` succeeds.
` );
	process.exit( result.status ?? 1 );
}
