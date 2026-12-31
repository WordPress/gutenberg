import { readFileSync } from 'fs';
import { writeFile, mkdir, readFile } from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { camelCase } from 'change-case';

/**
 * The package.json files already read, keyed by their path.
 */
const packageJsonCache = new Map();

/**
 * Read a package.json from an explicit file path, caching it by that path.
 * A file that cannot be read or parsed is reported as `null`.
 *
 * @param {string} packageJsonPath Absolute path to package.json file.
 * @return {Record<string, any>|null} Parsed package.json, or null when there is none to read.
 */
function getPackageInfoFromFile( packageJsonPath ) {
	if ( packageJsonCache.has( packageJsonPath ) ) {
		return packageJsonCache.get( packageJsonPath );
	}

	let packageJson;
	try {
		packageJson = JSON.parse( readFileSync( packageJsonPath, 'utf8' ) );
	} catch {
		packageJson = null;
	}

	packageJsonCache.set( packageJsonPath, packageJson );

	return packageJson;
}

/**
 * Prefix of the ids of the modules that expose a script's global to the bundle.
 * The rest of the id is the global itself, so scripts that share one, like
 * `react-dom` and `react-dom/client`, share the module too.
 */
const GLOBAL_MODULE_PREFIX = '\0wp-global:';

/**
 * Vendor packages that WordPress ships as scripts, with the global variable
 * each one is read from and the handle it is registered under.
 *
 * @type {Map<string, ScriptExternal>}
 */
const VENDOR_EXTERNALS = new Map( [
	[ 'react', { global: 'React', handle: 'react' } ],
	[ 'react-dom', { global: 'ReactDOM', handle: 'react-dom' } ],
	[ 'react-dom/client', { global: 'ReactDOM', handle: 'react-dom' } ],
	[
		'react/jsx-runtime',
		{ global: 'ReactJSXRuntime', handle: 'react-jsx-runtime' },
	],
	[
		'react/jsx-dev-runtime',
		{ global: 'ReactJSXRuntime', handle: 'react-jsx-runtime' },
	],
	[ 'moment', { global: 'moment', handle: 'moment' } ],
	[ 'lodash', { global: 'lodash', handle: 'lodash' } ],
	[ 'lodash-es', { global: 'lodash', handle: 'lodash' } ],
	[ 'jquery', { global: 'jQuery', handle: 'jquery' } ],
] );

/**
 * Generate a content hash from file contents.
 * Uses SHA256 algorithm for broad compatibility across Node.js versions.
 *
 * @param {string[]} filePaths - Absolute paths to files to hash
 * @param {string}   algorithm - Hash algorithm (default: 'sha256')
 * @param {number}   length    - Hash length (default: 20)
 * @return {Promise<string>} Content hash string
 */
async function generateContentHash(
	filePaths,
	algorithm = 'sha256',
	length = 20
) {
	const hashBuilder = createHash( algorithm );

	// Sort paths for deterministic ordering
	const sortedPaths = [ ...filePaths ].sort();

	// Read and hash each file
	for ( const filePath of sortedPaths ) {
		const content = await readFile( filePath );
		hashBuilder.update( content );
	}

	// Generate hash as hex string and truncate
	const fullHash = hashBuilder.digest( 'hex' );
	return fullHash.slice( 0, length );
}

/**
 * Check if a package import is a script module.
 * A package is considered a script module if it has wpScriptModuleExports
 * and the specific import path (root or subpath) is declared in wpScriptModuleExports.
 *
 * @param {Record<string, any>} packageJson Package.json object.
 * @param {string|null}         subpath     Subpath after package name, or null for root import.
 * @return {boolean} True if the import is a script module.
 */
function isScriptModuleImport( packageJson, subpath ) {
	const { wpScriptModuleExports } = packageJson;

	if ( ! wpScriptModuleExports ) {
		return false;
	}

	// Root import: @wordpress/package-name
	if ( ! subpath ) {
		if ( typeof wpScriptModuleExports === 'string' ) {
			return true;
		}
		if (
			typeof wpScriptModuleExports === 'object' &&
			wpScriptModuleExports[ '.' ]
		) {
			return true;
		}
		return false;
	}

	// Subpath import: @wordpress/package-name/subpath
	if (
		typeof wpScriptModuleExports === 'object' &&
		wpScriptModuleExports[ `./${ subpath }` ]
	) {
		return true;
	}

	return false;
}

/**
 * @callback ResolveRequest
 *
 * @param {string} specifier Import specifier to resolve from the same importer as the request.
 * @return {Promise<import('rolldown').ResolvedId|null>} What Rolldown's resolver makes of it, or null when it resolves nothing.
 */

/**
 * @typedef  {Object} RequestContext
 *
 * @property {boolean}        isScriptModuleOutput Whether the bundle is written as a script module.
 * @property {ResolveRequest} resolve              Resolves a specifier the way the bundle does, which tells a handler where a package lives.
 */

/**
 * A request externalized as a script, read from a global.
 *
 * @typedef  {Object} ScriptExternal
 *
 * @property {string} global Global the script is read from, below `window`, e.g. `wp.blocks`.
 * @property {string} handle Handle the script is registered under, e.g. `wp-blocks`.
 */

/**
 * A request externalized as a script module, left as an import.
 *
 * @typedef  {Object} ScriptModuleExternal
 *
 * @property {true}    scriptModule        Marks the request as a script module.
 * @property {boolean} [moduleSideEffects] Whether importing the script module has side effects.
 */

/**
 * What to do with one request: an object to externalize it, `false` to bundle
 * it, or `undefined` to leave it to the defaults.
 *
 * @typedef {ScriptExternal|ScriptModuleExternal|false|undefined} RequestExternal
 */

/**
 * @callback HandleRequest
 *
 * @param {string}         specifier Import specifier, e.g. `@wordpress/blocks`.
 * @param {RequestContext} context   Context the request is made in.
 * @return {RequestExternal|Promise<RequestExternal>} What to do with the request.
 */

/**
 * Create a handler that externalizes a namespace of packages the way WordPress
 * exposes `@wordpress/*` as `window.wp.*`.
 *
 * The packages decide for themselves: the handler reads the `wpScript` and
 * `wpScriptModuleExports` fields of the imported package, and bundles a package
 * that declares neither. It finds the package through Rolldown's own resolver,
 * so a package the bundle cannot resolve is one the handler cannot externalize.
 *
 * A script is read from `window.<global>.<camelCased name>` and registered
 * under `<handlePrefix>-<name>`.
 *
 * @param {string} namespace              Namespace without its `@`, e.g. `woo` for `@woo/*`.
 * @param {Object} options
 * @param {string} options.global         Global the namespace is read from, below `window`, e.g. `woo`.
 * @param {string} [options.handlePrefix] Prefix of the handles. Defaults to the namespace.
 * @return {HandleRequest} Handler for the namespace.
 */
export function namespaceHandler(
	namespace,
	{ global, handlePrefix = namespace }
) {
	const prefix = `@${ namespace }/`;

	return async ( specifier, { isScriptModuleOutput, resolve } ) => {
		if ( ! specifier.startsWith( prefix ) ) {
			return undefined;
		}

		// Extract the subpath from the import
		// e.g., '@wordpress/blocks/sub/path' → subpath='sub/path'
		const parts = specifier.split( '/' );
		const subpath = parts.length > 2 ? parts.slice( 2 ).join( '/' ) : null;

		const resolved = await resolve( specifier );
		const packageJson = resolved?.packageJsonPath
			? getPackageInfoFromFile( resolved.packageJsonPath )
			: null;

		if ( ! packageJson ) {
			return false;
		}

		let isScriptModule = isScriptModuleImport( packageJson, subpath );
		let isScript = !! packageJson.wpScript;
		if ( isScriptModule && isScript ) {
			// If the package is both a script and a script module, rely on the format being built
			isScript = ! isScriptModuleOutput;
			isScriptModule = isScriptModuleOutput;
		}

		if ( isScriptModule ) {
			return {
				scriptModule: true,
				moduleSideEffects: !! packageJson.sideEffects,
			};
		}

		if ( isScript ) {
			return {
				global: `${ global }.${ camelCase(
					parts.slice( 1 ).join( '/' )
				) }`,
				handle: `${ handlePrefix }-${ parts[ 1 ] }`,
			};
		}

		return false;
	};
}

const wordPressNamespaceHandler = namespaceHandler( 'wordpress', {
	global: 'wp',
	handlePrefix: 'wp',
} );

/**
 * The packages WordPress ships itself: the `@wordpress/*` namespace and the
 * vendor libraries. Consulted for every request the `handleRequest` option
 * leaves undecided.
 *
 * @type {HandleRequest}
 */
const handleRequestByDefault = ( specifier, context ) =>
	VENDOR_EXTERNALS.get( specifier ) ??
	wordPressNamespaceHandler( specifier, context );

/**
 * @typedef  {Object} WordPressExternalsOptions
 *
 * @property {HandleRequest} [handleRequest]     Decides what to do with a request, ahead of the defaults.
 * @property {Array<string>} [extraDependencies] Additional dependencies to include in the asset file.
 * @property {boolean}       [generateAssetFile] Whether to generate the .asset.php file. Default true.
 */

/**
 * WordPress externals plugin for Rolldown.
 *
 * The plugin handles WordPress package externals and vendor libraries, treating
 * them as external dependencies available via global variables.
 *
 * Scripts are read from their globals, through a generated module that exports
 * the global. Script modules stay external imports, resolved by the import map.
 *
 * @param {WordPressExternalsOptions} options Plugin options.
 * @return {import('rolldown').Plugin} Rolldown plugin object.
 */
export default function wordPressExternals( {
	handleRequest,
	extraDependencies = [],
	generateAssetFile = true,
} = {} ) {
	/**
	 * Whether the bundle is written as a script module, which decides what a
	 * package that is both a script and a script module is treated as. Taken
	 * from the output options, which Rolldown resolves before it builds the
	 * module graph.
	 *
	 * @type {boolean|undefined}
	 */
	let isScriptModuleOutput;

	const dependencies = new Set();
	const moduleDependencies = new Map();

	return {
		name: 'wordpress-externals',

		outputOptions( options ) {
			// An unset format is the `es` default.
			const format = options.format ?? 'es';
			isScriptModuleOutput = [ 'es', 'esm', 'module' ].includes( format );

			// A bundle written more than once resolves its modules again for
			// each output, so each one starts a fresh list of dependencies.
			dependencies.clear();
			moduleDependencies.clear();

			return null;
		},

		async resolveId( source, importer, extraOptions ) {
			if ( isScriptModuleOutput === undefined ) {
				throw new Error(
					'wordpress-externals: the output format is unknown, because Rolldown resolved a module before it resolved the output options.'
				);
			}

			if ( extraOptions.isEntry ) {
				return null;
			}

			/** @type {RequestContext} */
			const context = {
				isScriptModuleOutput,
				resolve: ( specifier ) =>
					this.resolve( specifier, importer, { skipSelf: true } ),
			};
			const external =
				( await handleRequest?.( source, context ) ) ??
				( await handleRequestByDefault( source, context ) );

			if ( ! external ) {
				return null;
			}

			if ( 'scriptModule' in external ) {
				if ( extraOptions.kind !== 'dynamic-import' ) {
					moduleDependencies.set( source, 'static' );
				} else if ( ! moduleDependencies.has( source ) ) {
					moduleDependencies.set( source, 'dynamic' );
				}

				return {
					id: source,
					external: true,
					moduleSideEffects: !! external.moduleSideEffects,
				};
			}

			dependencies.add( external.handle );

			return GLOBAL_MODULE_PREFIX + external.global;
		},

		load: {
			filter: { id: /^\0wp-global:/ },
			handler( id ) {
				const global = id.slice( GLOBAL_MODULE_PREFIX.length );

				return {
					code: `module.exports = window.${ global };`,
					moduleType: 'js',
				};
			},
		},

		async writeBundle( outputOptions, bundle ) {
			// Only generate asset file if requested
			if ( ! generateAssetFile ) {
				return;
			}

			// Merge discovered dependencies with extra dependencies
			const allDependencies = new Set( [
				...dependencies,
				...extraDependencies,
			] );

			const dependenciesString = Array.from( allDependencies )
				.sort()
				.map( ( dep ) => `'${ dep }'` )
				.join( ', ' );

			// The asset file sits next to the entry chunk and takes its name,
			// so `index.min.js` gets `index.min.asset.php`. It describes the
			// dependencies of the whole bundle, which only makes sense for a
			// bundle with a single entry.
			const entryChunks = Object.values( bundle ).filter(
				( output ) => output.type === 'chunk' && output.isEntry
			);

			if ( entryChunks.length !== 1 ) {
				throw new Error(
					`wordpress-externals: an asset file describes a bundle with one entry chunk, and this bundle has ${ entryChunks.length }.`
				);
			}

			const outputDir = outputOptions.file
				? path.dirname( outputOptions.file )
				: ( outputOptions.dir ?? '.' );

			const chunkPath = path.join( outputDir, entryChunks[ 0 ].fileName );

			// Generate content-based version hash
			const version = await generateContentHash( [ chunkPath ] );

			// Format module dependencies as array of arrays with 'id' and 'import' keys
			const moduleDependenciesString = Array.from(
				moduleDependencies.entries()
			)
				.sort( ( [ a ], [ b ] ) => a.localeCompare( b ) )
				.map(
					( [ dep, kind ] ) =>
						`array('id' => '${ dep }', 'import' => '${ kind }')`
				)
				.join( ', ' );

			const parts = [
				`'dependencies' => array(${ dependenciesString })`,
			];
			if ( moduleDependenciesString ) {
				parts.push(
					`'module_dependencies' => array(${ moduleDependenciesString })`
				);
			}
			parts.push( `'version' => '${ version }'` );
			const assetContent = `<?php return array(${ parts.join( ', ' ) });`;

			const assetFilePath = path.join(
				path.dirname( chunkPath ),
				`${ path.basename(
					chunkPath,
					path.extname( chunkPath )
				) }.asset.php`
			);

			await mkdir( path.dirname( assetFilePath ), {
				recursive: true,
			} );
			await writeFile( assetFilePath, assetContent );
		},
	};
}
