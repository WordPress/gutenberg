#!/usr/bin/env node
'use strict';

// Fails when `npm ls` finds a `package-lock.json` entry that is missing or
// outside the range a dependent requires.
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
		// Unicode tree characters cannot appear in a package name.
		'--unicode',
	],
	{
		cwd: path.resolve( __dirname, '../..' ),
		// Only the tree on stdout names the range and dependent of an invalid entry.
		stdio: [ 'ignore', 'pipe', 'inherit' ],
		encoding: 'utf8',
		// A larger tree sets `result.error` to ENOBUFS.
		maxBuffer: 32 * 1024 * 1024,
		shell: ! npmExecPath && process.platform === 'win32',
	}
);

if ( result.error ) {
	throw result.error;
}

if ( result.status !== 0 ) {
	const problems = new Set();
	for ( const line of result.stdout.split( /\r?\n/ ) ) {
		// Invalid entries and missing dependencies fail; missing optional ones do not.
		if (
			line.includes( ' invalid: ' ) ||
			line.includes( 'UNMET DEPENDENCY ' )
		) {
			problems.add(
				line.replace( /^[│├└─┬ ]+/, '' ).replace( ' deduped ', ' ' )
			);
		}
	}

	if ( problems.size === 0 ) {
		console.error( '`npm ls --all --package-lock-only` failed.' );
		process.exit( result.status ?? 1 );
	}

	console.error( `
package-lock.json does not satisfy these dependencies. An invalid entry
names the range it fails and the package that requires it:

${ [ ...problems ].join( '\n' ) }

To fix, run \`npm update <package> --package-lock-only --ignore-scripts\` for
each missing or invalid package, or for the package that requires it, until
\`npm ls --all --package-lock-only\` succeeds.
` );
	process.exit( result.status ?? 1 );
}
