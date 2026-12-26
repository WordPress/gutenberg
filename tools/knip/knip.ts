/**
 * Knip configuration for the packages in `packages/`.
 *
 * Each package's entry files come from its `package.json` and from the
 * repository's own test and source rules, so a new package is checked without
 * any change here.
 *
 * The `lint` script treats Knip's configuration hints as errors, so an entry
 * or ignore pattern below that stops matching a file fails the check. Paths
 * are relative to the repository root, because the `lint` script runs Knip
 * from there.
 */
import { existsSync, globSync, readFileSync, readdirSync } from 'node:fs';
import { join, matchesGlob, sep } from 'node:path';
import type { KnipConfig, KnipConfiguration } from 'knip';
import { isTestSourceFile } from '../../packages/wp-build/lib/source-files.mjs';
import {
	TEST_PATTERNS,
	discoverTestFiles,
} from '../../test/unit/scripts/discover-test-files.mjs';

const ROOT = join( import.meta.dirname, '../..' );
const EXT = '@([cm]js|[cm]ts|js|jsx|ts|tsx)';
const STORE_MODULE =
	'@(actions|resolvers|selectors|private-actions|private-selectors).@(js|ts)';

// Entry patterns for every package. Each package gets only the patterns that
// match one of its files, because Knip reports a pattern with no match.
const SHARED_ENTRIES = [
	`src/index.${ EXT }`,
	// Global type declarations, which nothing imports.
	'src/**/*.d.ts',
	// Stories, including those in `stories/e2e/` that Playwright loads.
	`src/**/stories/**/*.story.${ EXT }`,
	// Unit tests, found the same way as the test runner finds them.
	...TEST_PATTERNS,
];

// Files that are loaded in a way that `package.json` does not show.
const EXTRA_ENTRIES: Record< string, string[] > = {
	// PHP enqueues the scripts of the test plugins.
	'e2e-tests': [ 'plugins/**/*.@(js|mjs)' ],
	// Declares a global type, so nothing imports it.
	'edit-site': [ 'src/utils/types.ts' ],
	// Build and benchmark scripts that run from the command line.
	hooks: [ 'benchmark/*.js' ],
	i18n: [ 'benchmark/*.js' ],
	url: [ 'scripts/*.js' ],
	// `@wordpress/create-block` loads templates by path.
	'create-block-interactive-template': [ 'index.js' ],
	'create-block-tutorial-template': [ 'index.js' ],
	// `bin/wp-scripts.js` runs each script by name, and projects import the
	// configs and plugins by path.
	scripts: [ 'scripts/*.js', 'config/*.@(js|cjs|mjs)', 'plugins/*/index.js' ],
	// `tools/eslint/config.mjs` imports it.
	'wp-build': [ 'eslint-overrides.cjs' ],
};

/**
 * Lists the files in a directory and its subdirectories.
 *
 * @param dir Directory relative to the repository root.
 * @return Paths relative to `dir`, with `/` as the separator on every platform.
 */
function listFiles( dir: string ) {
	if ( ! existsSync( join( ROOT, dir ) ) ) {
		return [];
	}
	return readdirSync( join( ROOT, dir ), { recursive: true } ).map(
		( file ) => String( file ).split( sep ).join( '/' )
	);
}

/**
 * Maps a built file in `package.json` back to its source files. Knip cannot do
 * this, because `build/` and `build-module/` do not exist before a build.
 *
 * A trailing wildcard, such as `./build-module/*` or `./build-module/*.mjs`,
 * publishes every module under it, so each of their source files is an entry,
 * except the files that the build leaves out.
 *
 * @param packageDir Package directory relative to the repository root.
 * @param sources    Source files of the package, relative to `packageDir`.
 * @param path       Path from `package.json`, such as `./build-module/store/index.mjs`.
 * @return Source files relative to `packageDir`, empty for any other path.
 */
function toSources(
	packageDir: string,
	sources: string[],
	path: string
): string[] {
	const match = /^(?:\.\/)?build(?:-module)?\/(.+)$/.exec( path );
	if ( ! match ) {
		return [];
	}
	if ( ! match[ 1 ].includes( '*' ) ) {
		const file = /^(.+)\.(?:mjs|cjs|js)$/.exec( match[ 1 ] );
		return file ? [ `src/${ file[ 1 ] }.${ EXT }` ] : [];
	}
	const wildcard = /^([^*]*)\*(?:\.(?:mjs|cjs|js))?$/.exec( match[ 1 ] );
	if ( ! wildcard ) {
		throw new Error(
			`${ packageDir }/package.json: knip.ts does not support the export "${ path }".`
		);
	}
	return sources.filter(
		( source ) =>
			source.startsWith( `src/${ wildcard[ 1 ] }` ) &&
			matchesGlob( source, `**/*.${ EXT }` ) &&
			! /\.d\.[cm]?ts$/.test( source ) &&
			! isTestSourceFile( `${ packageDir }/${ source }` )
	);
}

/**
 * Collects every string value in a `package.json` field.
 *
 * @param value Field value, such as `exports`.
 * @return Strings in the value.
 */
function strings( value: unknown ): string[] {
	if ( typeof value === 'string' ) {
		return [ value ];
	}
	if ( value && typeof value === 'object' ) {
		return Object.values( value ).flatMap( strings );
	}
	return [];
}

const rootManifest = JSON.parse(
	readFileSync( join( ROOT, 'package.json' ), 'utf8' )
);
const testFiles = discoverTestFiles( ROOT );
const workspaces: Record< string, { entry: string[]; project?: string[] } > = {
	// Leave out the files at the root of the repository.
	'.': { entry: [], project: [] },
};

for ( const name of readdirSync( join( ROOT, 'packages' ) ) ) {
	const dir = `packages/${ name }`;
	const manifestPath = join( ROOT, dir, 'package.json' );
	if ( ! existsSync( manifestPath ) ) {
		continue;
	}
	const manifest = JSON.parse( readFileSync( manifestPath, 'utf8' ) );
	const sources = listFiles( `${ dir }/src` ).map(
		( file ) => `src/${ file }`
	);
	const files = [
		...sources,
		...testFiles
			.filter( ( file ) => file.startsWith( `${ dir }/` ) )
			.map( ( file ) => file.slice( dir.length + 1 ) ),
	];
	const published = [
		manifest.main,
		manifest.module,
		manifest.exports,
		manifest.wpScriptModuleExports,
	]
		.flatMap( strings )
		.flatMap( ( path ) => toSources( dir, sources, path ) );
	// `wp-build` bundles each worker from its source path. See
	// `getWorkerEntryPath()` in `packages/wp-build/lib/worker-build.mjs`.
	const workers = Object.values(
		( manifest.wpWorkers ?? {} ) as Record<
			string,
			string | { entry: string }
		>
	).map( ( worker ) =>
		( typeof worker === 'string' ? worker : worker.entry ).replace(
			/^\.\//,
			''
		)
	);

	workspaces[ dir ] = {
		entry: [
			...new Set( [
				...SHARED_ENTRIES.filter( ( glob ) =>
					files.some( ( file ) => matchesGlob( file, glob ) )
				),
				...published,
				...workers,
				...( EXTRA_ENTRIES[ name ] ?? [] ),
			] ),
		],
	};
}

/**
 * Lists the `@wordpress/components` files that export a component both by
 * name and as the default. Docgen needs the named export (see
 * `packages/components/CONTRIBUTING.md`), but Knip reports it as unused when
 * every consumer imports the default. Knip can only skip a whole file, so it
 * does not check the other exports of these files.
 *
 * @return Paths relative to the repository root.
 */
function componentsWithNamedAndDefaultExport() {
	const dir = 'packages/components/src';
	return listFiles( dir )
		.map( ( file ) => `${ dir }/${ file }` )
		.filter( ( file ) => /\.tsx?$/.test( file ) )
		.filter( ( file ) => {
			const source = readFileSync( join( ROOT, file ), 'utf8' );
			const name = /^export default (\w+);$/m.exec( source )?.[ 1 ];
			return (
				name !== undefined &&
				new RegExp( `^export (const|function) ${ name }\\b`, 'm' ).test(
					source
				)
			);
		} );
}

/**
 * Knip has no configuration hint for an `ignoreIssues` pattern that matches
 * nothing, so this throws instead, and a stale pattern fails the check.
 *
 * @param issues Issue types to skip, by file glob.
 * @return The same issues.
 */
function existing(
	issues: NonNullable< KnipConfiguration[ 'ignoreIssues' ] >
) {
	for ( const glob of Object.keys( issues ) ) {
		if ( globSync( glob, { cwd: ROOT } ).length === 0 ) {
			throw new Error(
				`knip.ts: the ignoreIssues pattern "${ glob }" matches no file. Update or remove it.`
			);
		}
	}
	return issues;
}

const config: KnipConfig = {
	// An export that its own file uses is not dead code.
	ignoreExportsUsedInFile: true,
	// Check only `packages/*`.
	ignoreWorkspaces: rootManifest.workspaces.filter(
		( workspace: string ) =>
			workspace !== 'packages/*' && ! workspace.startsWith( '!' )
	),
	// Test fixtures. Some tests load them by path, which Knip cannot see, so
	// unused fixtures and test helpers in these folders are not reported.
	ignoreFiles: [ 'packages/**/@(test|__tests__)/**/fixtures/**' ],
	ignoreIssues: {
		...existing( {
			// Store modules whose namespace imports are spread or cast before
			// they reach the store, which Knip cannot follow. It sees the
			// other stores pass the namespace whole, so it skips those.
			[ `packages/core-data/src/${ STORE_MODULE }` ]: [ 'exports' ],
			[ `packages/data/src/redux-store/metadata/${ STORE_MODULE }` ]: [
				'exports',
			],
			// Third-party code, kept as published.
			'packages/global-styles-ui/src/font-library/lib/**': [
				'exports',
				'types',
			],
		} ),
		...Object.fromEntries(
			componentsWithNamedAndDefaultExport().map( ( file ) => [
				file,
				[ 'exports' ],
			] )
		),
	},
	workspaces,
};

export default config;
