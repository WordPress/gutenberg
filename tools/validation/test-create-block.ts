#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import type { SpawnSyncOptions } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';

const __dirname = path.dirname( fileURLToPath( import.meta.url ) );
const ROOT = path.resolve( __dirname, '../..' );
const require = createRequire( import.meta.url );

const ES5_BLOCK = path.join( ROOT, 'example-static-es5' );
const STATIC_BLOCK = path.join( ROOT, 'example-static' );
/*
 * Scaffolded inside this workspace, so `tsc` resolves `@wordpress/*` types to
 * the local packages declared in its `devDependencies`.
 */
const TYPESCRIPT_BLOCK = path.join( __dirname, 'example-typescript' );

/*
 * `npm` is a `.cmd` shim on Windows that only resolves through the shell. Only
 * pass this to `npm`: under a shell, a `process.execPath` containing spaces
 * (e.g. `C:\Program Files\nodejs\node.exe`) would be split into two arguments.
 */
const NEEDS_SHELL = process.platform === 'win32';

/**
 * Log a status message.
 *
 * @param message
 */
function status( message: string ) {
	console.log( '\n' + chalk.bold.blue( message ) + '\n' );
}

/**
 * Log an error message and exit.
 *
 * @param message
 */
function fail( message: string ) {
	console.error( '\n' + chalk.bold.red( message ) + '\n' );
	process.exit( 1 );
}

/**
 * Execute a command and exit on failure.
 *
 * @param command Command to execute.
 * @param args    Command arguments.
 * @param options Spawn options.
 */
function run(
	command: string,
	args: string[],
	options: SpawnSyncOptions = {}
) {
	const result = spawnSync( command, args, {
		stdio: 'inherit',
		...options,
	} );
	if ( result.error ) {
		fail( `Failed to spawn ${ command }: ${ result.error.message }` );
	}
	if ( result.status !== 0 ) {
		process.exit( result.status ?? 1 );
	}
}

/**
 * Resolve a bin via module resolution rather than a `node_modules/.bin` path,
 * whose location depends on the install layout.
 *
 * @param pkg     Package declaring the bin.
 * @param binName Bin entry name.
 * @return Absolute path to the bin script.
 */
function resolveBin( pkg: string, binName: string ) {
	const packageJsonPath = require.resolve( `${ pkg }/package.json` );
	const { bin } = require( packageJsonPath );
	return path.resolve(
		path.dirname( packageJsonPath ),
		typeof bin === 'string' ? bin : bin[ binName ]
	);
}

const WP_CREATE_BLOCK = resolveBin(
	'@wordpress/create-block',
	'wp-create-block'
);
const WP_SCRIPTS = resolveBin( '@wordpress/scripts', 'wp-scripts' );

/**
 * Execute `wp-create-block` and exit on failure.
 *
 * @param args    Command arguments.
 * @param options Spawn options.
 */
function wpCreateBlock( args: string[], options: SpawnSyncOptions = {} ) {
	run( process.execPath, [ WP_CREATE_BLOCK, ...args ], options );
}

/**
 * Execute a `wp-scripts` command inside a block directory.
 *
 * @param cwd  Block directory.
 * @param args Command arguments forwarded to `wp-scripts`.
 */
function wpScripts( cwd: string, ...args: string[] ) {
	run( process.execPath, [ WP_SCRIPTS, ...args ], { cwd } );
}

/*
 * Write an ESLint flat config that extends wp-scripts' default config but
 * uses the monorepo's custom import resolver. Local @wordpress/* packages
 * export paths pointing to built files (build-module/), but we haven't run
 * a build. The custom resolver maps these to source files (src/) instead.
 *
 * @param cwd Block directory.
 */
function writeESLintConfig( cwd: string ) {
	const resolverPath = path.join( ROOT, 'tools/eslint/import-resolver.cjs' );
	fs.writeFileSync(
		path.join( cwd, 'eslint.config.cjs' ),
		`const defaultConfig = require( '@wordpress/scripts/config/eslint.config.cjs' );

module.exports = [
	...defaultConfig,
	{
		settings: {
			'import/resolver': ${ JSON.stringify( resolverPath ) },
		},
	},
];
`
	);
}

/**
 * Mirrors `find <dir> -maxdepth <n> -type f | wc -l` from the original bash
 * script: counts files reachable from `dir` within `maxDepth` levels.
 *
 * This is used to verify the expected number of files are generated without relying on exact file names, which may change over time. We just want to
 * ensure a reasonable number of files are generated in the expected structure.
 *
 * @param dir      Directory to count files in.
 * @param maxDepth Maximum directory depth to traverse (1 = only count files directly in `dir`).
 *
 * @return Number of files found within `maxDepth` levels of `dir`.
 */
function countFiles( dir: string, maxDepth: number ) {
	let count = 0;
	const walk = ( current: string, depth: number ) => {
		for ( const entry of fs.readdirSync( current, {
			withFileTypes: true,
		} ) ) {
			if ( entry.isFile() ) {
				count++;
			} else if ( entry.isDirectory() && depth < maxDepth ) {
				walk( path.join( current, entry.name ), depth + 1 );
			}
		}
	};
	walk( dir, 1 );
	return count;
}

/**
 * Assert that the number of files in a directory matches the expected count.
 *
 * @param dir      Directory to count files in.
 * @param label    Label for error messages.
 * @param maxDepth Maximum directory depth to traverse (1 = only count files directly in `dir`).
 * @param expected Expected number of files.
 */
function expectFileCount(
	dir: string,
	label: string,
	maxDepth: number,
	expected: number
) {
	const actual = countFiles( dir, maxDepth );
	if ( actual !== expected ) {
		fail(
			`Expected ${ expected } files in ${ label }, but found ${ actual }.`
		);
	}
}

/**
 * Assert that the given files exist in a directory.
 *
 * @param dir   Directory to look in.
 * @param files File paths relative to `dir`.
 */
function expectFiles( dir: string, files: string[] ) {
	for ( const file of files ) {
		if ( ! fs.existsSync( path.join( dir, file ) ) ) {
			fail( `Expected ${ file } in ${ dir }.` );
		}
	}
}

/**
 * Clean up generated test blocks.
 */
function cleanup() {
	fs.rmSync( ES5_BLOCK, { recursive: true, force: true } );
	fs.rmSync( STATIC_BLOCK, { recursive: true, force: true } );
	fs.rmSync( TYPESCRIPT_BLOCK, { recursive: true, force: true } );
}

process.on( 'exit', cleanup );
process.on( 'SIGINT', () => process.exit( 1 ) );
process.on( 'SIGTERM', () => process.exit( 1 ) );

// First test block.
status( 'Scaffolding Example Static (ES5) block...' );
wpCreateBlock( [ 'example-static-es5', '-t', 'es5' ], {
	cwd: ROOT,
} );

status( 'Verifying project...' );
expectFileCount( ES5_BLOCK, 'the project root', 1, 8 );

// Second test block.
status( 'Scaffolding Example Static block...' );
wpCreateBlock( [ 'example-static', '--no-wp-scripts' ], {
	cwd: ROOT,
} );

status( 'Verifying project...' );
expectFileCount( STATIC_BLOCK, 'the project root', 1, 5 );
expectFileCount(
	path.join( STATIC_BLOCK, 'src' ),
	'the `src` directory',
	2,
	7
);

writeESLintConfig( STATIC_BLOCK );

status( 'Formatting files...' );
wpScripts( STATIC_BLOCK, 'format' );

status( 'Building block...' );
wpScripts( STATIC_BLOCK, 'build' );

status( 'Verifying build...' );
expectFileCount(
	path.join( STATIC_BLOCK, 'build' ),
	'the `build` directory',
	2,
	9
);

status( 'Linting CSS files...' );
wpScripts( STATIC_BLOCK, 'lint-style' );

// Ensure monorepo prelint:js scripts have run (e.g., build design tokens for ESLint).
status( 'Running prelint:js...' );
run( 'npm', [ 'run', 'prelint:js' ], { cwd: ROOT, shell: NEEDS_SHELL } );

status( 'Linting JavaScript files...' );
wpScripts( STATIC_BLOCK, 'lint-js' );

status( 'Creating a plugin zip file...' );
wpScripts( STATIC_BLOCK, 'plugin-zip' );

// Third test block.
status( 'Scaffolding Example TypeScript block...' );
wpCreateBlock( [ 'example-typescript', '--typescript', '--no-wp-scripts' ], {
	cwd: __dirname,
} );

status( 'Verifying project...' );
expectFileCount( TYPESCRIPT_BLOCK, 'the project root', 1, 6 );
expectFileCount(
	path.join( TYPESCRIPT_BLOCK, 'src' ),
	'the `src` directory',
	2,
	8
);
const TYPESCRIPT_SOURCES = [
	'src/style-imports.d.ts',
	'src/example-typescript/index.ts',
	'src/example-typescript/edit.tsx',
	'src/example-typescript/save.tsx',
	'src/example-typescript/view.ts',
];
expectFiles( TYPESCRIPT_BLOCK, [ 'tsconfig.json', ...TYPESCRIPT_SOURCES ] );

const { scripts, devDependencies } = JSON.parse(
	fs.readFileSync( path.join( TYPESCRIPT_BLOCK, 'package.json' ), 'utf8' )
);
if (
	scripts?.typecheck !== 'tsc' ||
	! devDependencies?.typescript ||
	! devDependencies?.[ '@types/react' ]
) {
	fail(
		'Expected the `typecheck` script and the `typescript` and `@types/react` dev dependencies in package.json.'
	);
}

writeESLintConfig( TYPESCRIPT_BLOCK );

status( 'Formatting files...' );
wpScripts( TYPESCRIPT_BLOCK, 'format' );

status( 'Building block...' );
wpScripts( TYPESCRIPT_BLOCK, 'build' );

status( 'Verifying build...' );
expectFileCount(
	path.join( TYPESCRIPT_BLOCK, 'build' ),
	'the `build` directory',
	2,
	9
);

status( 'Linting TypeScript files...' );
wpScripts( TYPESCRIPT_BLOCK, 'lint-js' );

// Type checking needs the declarations of the packages the block imports.
status( 'Building types of the imported packages...' );
run(
	'npm',
	[
		'run',
		'typecheck',
		'--',
		'packages/blocks/tsconfig.build.json',
		'packages/block-editor/tsconfig.build.json',
		'packages/i18n/tsconfig.build.json',
		'--noCheck',
	],
	{ cwd: ROOT, shell: NEEDS_SHELL }
);

/*
 * `npm run` puts the `tsc` bin of this workspace on the `PATH`, as the block
 * has no `node_modules` of its own.
 */
status( 'Verifying the files that tsc checks...' );
const listed = spawnSync(
	'npm',
	[ 'run', 'typecheck', '--silent', '--', '--listFilesOnly' ],
	{ cwd: TYPESCRIPT_BLOCK, encoding: 'utf8', shell: NEEDS_SHELL }
);
if ( listed.status !== 0 ) {
	fail( `Failed to list the files that tsc checks:\n${ listed.stderr }` );
}
const checkedFiles = new Set(
	listed.stdout.split( /\r?\n/ ).map( ( file ) => path.resolve( file ) )
);
for ( const file of TYPESCRIPT_SOURCES ) {
	if ( ! checkedFiles.has( path.join( TYPESCRIPT_BLOCK, file ) ) ) {
		fail( `Expected tsc to check ${ file }.` );
	}
}

status( 'Type checking TypeScript files...' );
run( 'npm', [ 'run', 'typecheck' ], {
	cwd: TYPESCRIPT_BLOCK,
	shell: NEEDS_SHELL,
} );
