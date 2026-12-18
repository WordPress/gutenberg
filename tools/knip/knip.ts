/**
 * Knip configuration for the packages in `packages/`.
 *
 * Each package's entry files come from its `package.json`, so a new package
 * is checked without any change here. Paths are relative to the repository
 * root, because the `lint` script runs Knip from there.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { KnipConfig } from 'knip';

const ROOT = join( import.meta.dirname, '../..' );
const EXT = '@([cm]js|[cm]ts|js|jsx|ts|tsx)';
const STORE_MODULE =
	'@(actions|resolvers|selectors|private-actions|private-selectors).@(js|ts)';

const SHARED_ENTRIES = [
	`src/index.${ EXT }`,
	// Global type declarations, which nothing imports.
	'src/**/*.d.ts',
	// Unit tests. See `test/unit/scripts/discover-test-files.mjs`.
	`**/__tests__/**/*.${ EXT }`,
	`**/test/*.${ EXT }`,
	`**/?(*.)test.${ EXT }`,
	// Stories, including those in `stories/e2e/` that Playwright loads.
	`src/**/stories/**/*.story.${ EXT }`,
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
	// Run by the `build` and `normalize-svg` scripts and by lint-staged.
	icons: [
		'lib/generate-library.cjs',
		'lib/generate-manifest-php.cjs',
		'lib/normalize-icon-svg.cjs',
	],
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
 * publishes every module under it, so each of their source files is an entry.
 * Files that the build leaves out are skipped, using the same rules as
 * `isTestSourceFile()` in `packages/wp-build/lib/source-files.mjs`.
 *
 * @param packageDir Package directory relative to the repository root.
 * @param path       Path from `package.json`, such as `./build-module/store/index.mjs`.
 * @return Globs or paths for the source files, empty for any other path.
 */
function toSources( packageDir: string, path: string ): string[] {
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
	const prefix = wildcard[ 1 ];
	return listFiles( `${ packageDir }/src/${ prefix }` )
		.filter(
			( file ) =>
				/\.([cm]?[jt]s|[jt]sx)$/.test( file ) &&
				! /\.d\.[cm]?ts$/.test( file ) &&
				! /(^|\/)(benchmark|__mocks__|__tests__|test|storybook|stories)\//.test(
					file
				) &&
				! /\.(spec|test)\.[^/]+$/.test( file )
		)
		.map( ( file ) => `src/${ prefix }${ file }` );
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

const workspaces: Record< string, { entry: string[]; project?: string[] } > = {
	// Leave out the files at the root of the repository.
	'.': { entry: [], project: [] },
};

for ( const name of readdirSync( join( ROOT, 'packages' ) ) ) {
	const manifestPath = join( ROOT, 'packages', name, 'package.json' );
	if ( ! existsSync( manifestPath ) ) {
		continue;
	}
	const manifest = JSON.parse( readFileSync( manifestPath, 'utf8' ) );
	const entries = [
		manifest.main,
		manifest.module,
		manifest.exports,
		manifest.wpScriptModuleExports,
	]
		.flatMap( strings )
		.flatMap( ( path ) => toSources( `packages/${ name }`, path ) );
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

	workspaces[ `packages/${ name }` ] = {
		entry: [
			...new Set( [
				...SHARED_ENTRIES,
				...entries,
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

const config: KnipConfig = {
	// An export that its own file uses is not dead code.
	ignoreExportsUsedInFile: true,
	ignoreWorkspaces: [
		'routes/*',
		'storybook',
		'test/*',
		'tools/*',
		'widgets/*',
	],
	// Test fixtures. Some tests load them by path, which Knip cannot see, so
	// unused fixtures and test helpers in these folders are not reported.
	ignoreFiles: [ 'packages/**/@(test|__tests__)/**/fixtures/**' ],
	ignoreIssues: {
		// Store modules: `createReduxStore()` exposes every export as a
		// selector, resolver or action.
		[ `packages/*/src/store/${ STORE_MODULE }` ]: [ 'exports' ],
		[ `packages/core-data/src/${ STORE_MODULE }` ]: [ 'exports' ],
		// `editor/src/store/private-actions.ts` re-exports it with `export *`.
		'packages/editor/src/dataviews/store/private-actions.ts': [ 'exports' ],
		[ `packages/data/src/redux-store/metadata/${ STORE_MODULE }` ]: [
			'exports',
		],
		// Third-party code, kept as published.
		'packages/global-styles-ui/src/font-library/lib/**': [
			'exports',
			'types',
		],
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
