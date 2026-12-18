/**
 * Knip configuration for the packages in `packages/`.
 *
 * Each package's entry files come from its `package.json`, so a new package
 * is checked without any change here. Paths are relative to the repository
 * root, because the `lint` script runs Knip from there.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { KnipConfig } from 'knip';

const ROOT = join( import.meta.dirname, '../..' );
const EXT = '@([cm]js|[cm]ts|js|jsx|ts|tsx)';

const SHARED_ENTRIES = [
	`src/index.${ EXT }`,
	// Global type declarations, which nothing imports.
	'src/**/*.d.ts',
	// Unit tests. See `test/unit/scripts/discover-test-files.mjs`.
	`**/__tests__/**/*.${ EXT }`,
	`**/test/*.${ EXT }`,
	`**/?(*.)test.${ EXT }`,
	// Stories, including those in `stories/e2e/` that Playwright loads.
	'src/**/stories/**/*.story.@(js|jsx|ts|tsx)',
];

// Files that are loaded in a way that `package.json` does not show.
const EXTRA_ENTRIES: Record< string, string[] > = {
	// The README tells consumers to import `build-module/<block>/init.mjs`.
	'block-library': [ 'src/*/init.ts' ],
	// PHP enqueues the scripts of the test plugins.
	'e2e-tests': [ 'plugins/**/*.@(js|mjs)' ],
	// Declares a global type, so nothing imports it.
	'edit-site': [ 'src/utils/types.ts' ],
	// Build and benchmark scripts that run from the command line.
	hooks: [ 'benchmark/*.js' ],
	i18n: [ 'benchmark/*.js' ],
	icons: [ 'lib/*.cjs' ],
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
 * Maps a built file in `package.json` back to its source file. Knip cannot do
 * this, because `build/` and `build-module/` do not exist before a build.
 *
 * @param path Path from `package.json`, such as `./build-module/store/index.mjs`.
 * @return Glob for the source file, or `undefined` for any other path.
 */
function toSource( path: string ) {
	const match = /^\.\/build(?:-module)?\/([^*]+)\.(?:mjs|cjs|js)$/.exec(
		path
	);
	return match ? `src/${ match[ 1 ] }.${ EXT }` : undefined;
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
		.map( toSource )
		.filter( ( entry ) => entry !== undefined );

	workspaces[ `packages/${ name }` ] = {
		entry: [
			...new Set( [
				...SHARED_ENTRIES,
				...entries,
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
	return readdirSync( join( ROOT, dir ), { recursive: true } )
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
	ignoreFiles: [ 'packages/**/fixtures/**' ],
	ignoreIssues: {
		// Store modules: `createReduxStore()` exposes every export as a
		// selector, resolver or action.
		'packages/*/src/**/@(actions|resolvers|selectors|private-actions|private-selectors).@(js|ts|tsx)':
			[ 'exports' ],
		'packages/data/src/redux-store/metadata/selectors.ts': [ 'exports' ],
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
