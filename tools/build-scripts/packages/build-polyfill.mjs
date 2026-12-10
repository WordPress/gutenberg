#!/usr/bin/env node

import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { createHash } from 'crypto';
import { readFile, writeFile, mkdir, copyFile } from 'fs/promises';
import { build } from 'rolldown';
import compat from 'core-js-compat';

const __dirname = path.dirname( fileURLToPath( import.meta.url ) );
const ROOT_DIR = path.resolve( __dirname, '../../..' );
/*
 * The script goes next to the other vendor scripts, and not in a directory of
 * its own, because Core treats every directory in `build/scripts` as a package
 * to copy to `wp-includes/js/dist` and register.
 */
const VENDORS_DIR = path.join( ROOT_DIR, 'build', 'scripts', 'vendors' );
// The entry is assembled in memory, so there is no entry file to point at.
const ENTRY = '\0polyfill-entry';

// Resolve `core-js` and the feature lists from this workspace, not the root.
const WORKSPACE_DIR = path.resolve( __dirname, '..' );
const requireFromWorkspace = createRequire(
	path.join( WORKSPACE_DIR, 'package.json' )
);

const { version } = requireFromWorkspace( 'core-js/package.json' );
const exclusions = requireFromWorkspace( '@wordpress/polyfill/exclusions' );
const inclusions = requireFromWorkspace( '@wordpress/polyfill/inclusions' );

/*
 * `@wordpress/babel-preset-default` shipped the polyfill before this script
 * took over building it, and WordPress Core builds from those files.
 */
const PRESET_BUILD_DIR = path.join(
	ROOT_DIR,
	'packages',
	'babel-preset-default',
	'build'
);

/**
 * Lists the `core-js` modules to bundle, in `core-js-compat` order.
 *
 * Passing the installed `core-js` version keeps a newer `core-js-compat` from
 * selecting a module that `core-js` does not ship.
 *
 * @return {string[]} Module names.
 */
function getModules() {
	// Resolve `targets` first, so that `inclusions` are added regardless.
	const { list } = compat( {
		modules: [ 'es.', 'web.' ],
		exclude: exclusions,
		targets: requireFromWorkspace( '@wordpress/browserslist-config' ),
		version,
	} );
	return compat( { modules: [ ...list, ...inclusions ], version } ).list;
}

/**
 * Builds the version of the `wp-polyfill` script, such as `3.39.0-7136bfd`.
 * The hash makes the version change when the modules change, which the
 * `core-js` version alone does not.
 *
 * @param {string[]} modules Module names.
 * @return {string} Script version.
 */
function getVersion( modules ) {
	const hash = createHash( 'sha256' )
		.update( modules.join( '\n' ) )
		.digest( 'hex' )
		.slice( 0, 7 );
	return `${ version }-${ hash }`;
}

/**
 * Builds the banner comment, which lists the bundled modules.
 *
 * @param {string[]} modules Module names.
 * @return {Promise<string>} Banner comment.
 */
async function getBanner( modules ) {
	const license = await readFile(
		requireFromWorkspace.resolve( 'core-js/LICENSE' ),
		'utf8'
	);
	const copyright = license
		.split( '\n' )
		.filter( ( line ) => line.startsWith( 'Copyright (c) ' ) )
		.map( ( line ) => ` * © ${ line.slice( 'Copyright (c) '.length ) }\n` )
		.join( '' );
	return (
		'/**\n' +
		` * core-js ${ version }\n` +
		copyright +
		` * license: https://github.com/zloirock/core-js/blob/v${ version }/LICENSE\n` +
		' * source: https://github.com/zloirock/core-js\n' +
		' *//*\n' +
		' * modules:\n' +
		modules.map( ( name ) => ` * ${ name }\n` ).join( '' ) +
		' */'
	);
}

/**
 * Bundles the given `core-js` modules into a strict-mode IIFE script.
 *
 * @param {Object}   options         Bundle options.
 * @param {string[]} options.modules Module names.
 * @param {string}   options.banner  Banner comment.
 * @param {string}   options.file    Output file.
 * @param {boolean}  options.minify  Whether to minify the output.
 * @return {Promise<void>} Promise that resolves once the script is written.
 */
async function bundle( { modules, banner, file, minify } ) {
	const entry = modules
		.map(
			( name ) =>
				`import ${ JSON.stringify(
					requireFromWorkspace.resolve( `core-js/modules/${ name }` )
				) };`
		)
		.join( '\n' );
	await build( {
		input: ENTRY,
		platform: 'browser',
		// Keep a very conservative ES2015 target
		transform: { target: 'es2015' },
		// Leave out the `// <module path>` comments, which contain local paths.
		experimental: { attachDebugInfo: 'none' },
		plugins: [
			{
				name: 'polyfill-entry',
				resolveId: ( id ) => ( id === ENTRY ? id : null ),
				load: ( id ) => ( id === ENTRY ? entry : null ),
			},
		],
		output: {
			file,
			format: 'iife',
			minify,
			// Only bundlers read the annotations, and this is a final asset.
			comments: { annotation: false },
			// The `;` keeps the IIFE from calling the end of a script that
			// WordPress concatenates before this one.
			postBanner: `${ banner }\n;`,
			// Rolldown drops the `'use strict'` of each CommonJS module.
			intro: "'use strict';",
		},
	} );
}

async function buildPolyfill() {
	const startTime = Date.now();
	const modules = getModules();
	const banner = await getBanner( modules );
	await mkdir( VENDORS_DIR, { recursive: true } );

	await Promise.all( [
		bundle( {
			modules,
			banner,
			file: path.join( VENDORS_DIR, 'polyfill.js' ),
			minify: false,
		} ),
		bundle( {
			modules,
			banner,
			file: path.join( VENDORS_DIR, 'polyfill.min.js' ),
			minify: true,
		} ),
		// The asset file of the `wp-polyfill` script handle.
		writeFile(
			path.join( VENDORS_DIR, 'polyfill.min.asset.php' ),
			`<?php return array('dependencies' => array(), 'version' => '${ getVersion(
				modules
			) }');`
		),
	] );

	await mkdir( PRESET_BUILD_DIR, { recursive: true } );
	await Promise.all( [
		copyFile(
			path.join( VENDORS_DIR, 'polyfill.js' ),
			path.join( PRESET_BUILD_DIR, 'polyfill.js' )
		),
		copyFile(
			path.join( VENDORS_DIR, 'polyfill.min.js' ),
			path.join( PRESET_BUILD_DIR, 'polyfill.min.js' )
		),
	] );

	const buildTime = Date.now() - startTime;
	console.log(
		`   ✔ Bundled polyfill [${ modules.length } core-js modules] (${ buildTime }ms)`
	);
}

buildPolyfill().catch( ( error ) => {
	console.error( '❌ Build failed:', error );
	process.exit( 1 );
} );
