import { walkFiles } from './find-files.mts';

const IGNORED_DIRECTORIES = new Set( [
	'.git',
	'node_modules',
	'build',
	'build-module',
	'build-types',
] );
const IGNORED_PATHS = new Set( [
	'packages/e2e-tests',
	// Uses Node's test runner.
	'test/ai-development',
	'vendor',
] );

export const VITEST_PROJECT_NAMES = [ 'node', 'jsdom', 'browser' ];

const TEST_EXT_PATTERN = '(?:[cm]js|[cm]ts|js|jsx|ts|tsx)';
const JSDOM_TEST_PATH_PATTERN = new RegExp(
	`\\.jsdom\\.test\\.${ TEST_EXT_PATTERN }$`
);
const BROWSER_TEST_PATH_PATTERN = new RegExp(
	`\\.browser\\.test\\.${ TEST_EXT_PATTERN }$`
);

const TEST_EXTENSIONS = new RegExp( `\\.${ TEST_EXT_PATTERN }$` );
const DECLARATION_EXTENSIONS = /\.d\.[cm]?ts$/;
const TEST_PATH_PATTERN = /(?:^|\/)(?:[^/]*\.)?test\.[^.]+$/;
const TEST_DIRECTORY_PATTERN = /(?:^|\/)(?:__tests__\/|test\/[^/]+$)/;

export function discoverTestFiles( rootDir ) {
	const files = walkFiles(
		rootDir,
		( name, relativePath ) =>
			IGNORED_DIRECTORIES.has( name ) || IGNORED_PATHS.has( relativePath )
	);
	return Array.from( files )
		.filter(
			( file ) =>
				file !== 'packages/e2e-test-utils-playwright/src/test.ts' &&
				TEST_EXTENSIONS.test( file ) &&
				! DECLARATION_EXTENSIONS.test( file ) &&
				( TEST_PATH_PATTERN.test( file ) ||
					TEST_DIRECTORY_PATTERN.test( file ) )
		)
		.sort();
}

export function getTestEnvironmentName( testPath ) {
	if ( BROWSER_TEST_PATH_PATTERN.test( testPath ) ) {
		return 'browser';
	}

	if ( JSDOM_TEST_PATH_PATTERN.test( testPath ) ) {
		return 'jsdom';
	}

	return 'node';
}

export function getVitestTestsByProject( discoveredTests ) {
	const testsByProject = Object.fromEntries(
		VITEST_PROJECT_NAMES.map( ( projectName ) => [ projectName, [] ] )
	);

	for ( const testPath of discoveredTests ) {
		testsByProject[ getTestEnvironmentName( testPath ) ].push( testPath );
	}

	return testsByProject;
}

export function findOverlappingVitestProjectTests( testsByProject ) {
	const projectOwners = new Map();

	for ( const [ projectName, projectTests ] of Object.entries(
		testsByProject
	) ) {
		for ( const testPath of projectTests ) {
			const owners = projectOwners.get( testPath ) ?? [];
			owners.push( projectName );
			projectOwners.set( testPath, owners );
		}
	}

	return [ ...projectOwners ]
		.filter( ( [ , owners ] ) => owners.length > 1 )
		.map(
			( [ testPath, owners ] ) =>
				`${ testPath }: ${ owners.join( ', ' ) }`
		);
}
