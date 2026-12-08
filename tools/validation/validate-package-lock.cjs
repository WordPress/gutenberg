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
		'--json',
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
	let tree;
	try {
		tree = JSON.parse( result.stdout );
	} catch ( error ) {
		console.error(
			`Could not parse the output of \`npm ls --all --package-lock-only --json\`: ${ error.message }`
		);
		process.exit( result.status ?? 1 );
	}

	// Maps `package@version` to the set of `"range" from location` items it fails.
	const invalid = new Map();
	const missing = new Set();
	const visit = ( dependencies ) => {
		for ( const [ name, node ] of Object.entries( dependencies ?? {} ) ) {
			// npm joins items with ", " and writes each range as a JSON string.
			if ( typeof node.invalid === 'string' ) {
				const id = `${ name }@${ node.version }`;
				const items = invalid.get( id ) ?? new Set();
				const matches = node.invalid.match(
					/"(?:[^"\\]|\\.)*" from .+?(?=, "|$)/g
				);
				// An `invalid` string that does not split into items prints whole.
				if ( matches?.join( ', ' ) === node.invalid ) {
					matches.forEach( ( item ) => items.add( item ) );
				} else {
					items.add( node.invalid );
				}
				invalid.set( id, items );
			}
			// npm does not mark a missing optional dependency `missing`.
			if ( node.missing ) {
				for ( const problem of node.problems ?? [] ) {
					if ( problem.startsWith( 'missing: ' ) ) {
						missing.add( problem );
					}
				}
			}
			visit( node.dependencies );
		}
	};
	visit( tree.dependencies );

	const problems = [
		...[ ...invalid ].map(
			( [ id, items ] ) =>
				`${ id } invalid: ${ [ ...items ].join( ', ' ) }`
		),
		...missing,
	];

	if ( problems.length === 0 ) {
		console.error( '`npm ls --all --package-lock-only` failed.' );
		process.exit( result.status ?? 1 );
	}

	console.error( `
package-lock.json does not satisfy these dependencies. An invalid entry
lists each range it fails and the package that requires that range:

${ problems.join( '\n' ) }

To fix, run \`npm update <package> --package-lock-only --ignore-scripts\` for
each missing or invalid package, or for the package that requires it, until
\`npm ls --all --package-lock-only\` succeeds.
` );
	process.exit( result.status ?? 1 );
}
