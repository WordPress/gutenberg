#!/usr/bin/env node

// Fails when `npm ls` finds a `package-lock.json` entry that is missing or
// outside the range a dependent requires.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname( fileURLToPath( import.meta.url ) );

type TreeNode = {
	version?: string;
	invalid?: string;
	dependencies?: Record< string, TreeNode >;
};

if ( process.env.GUTENBERG_VALIDATE_PACKAGE_LOCK === 'NEVER' ) {
	console.warn(
		'Not checking package-lock.json (GUTENBERG_VALIDATE_PACKAGE_LOCK=NEVER).'
	);
	process.exit( 0 );
}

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
	let tree: TreeNode;
	try {
		tree = JSON.parse( result.stdout );
	} catch ( error ) {
		console.error(
			`Could not parse the output of \`npm ls --all --package-lock-only --json\`: ${ error instanceof Error ? error.message : String( error ) }`
		);
		process.exit( result.status ?? 1 );
	}

	// Maps `package@version` to the set of `"range" from location` items it fails.
	const invalid = new Map< string, Set< string > >();
	const visit = ( dependencies: TreeNode[ 'dependencies' ] ) => {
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
			visit( node.dependencies );
		}
	};
	visit( tree.dependencies );

	// npm's stderr names the range and dependent of a missing entry, but only
	// the location of an invalid one.
	if ( invalid.size > 0 ) {
		const lines = [ ...invalid ].map(
			( [ id, items ] ) =>
				`${ id } invalid: ${ [ ...items ].join( ', ' ) }`
		);
		console.error( `
These package-lock.json entries are outside a range that a dependent
requires. Each lists the ranges it fails and the package that requires each:

${ lines.join( '\n' ) }` );
	}

	console.error( `
To fix, run \`npm update <package> --package-lock-only --ignore-scripts\` for
each missing or invalid package, or for the package that requires it, until
\`npm ls --all --package-lock-only\` succeeds.
` );
	process.exit( result.status ?? 1 );
}
