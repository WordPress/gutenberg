/**
 * Bundles src/editor for WordPress: `node tools-local/build.mjs [--watch]`.
 * `BUILD_DIR` is another folder to write to, to try a build without serving it.
 *
 * `@wordpress/*` and React are the copies WordPress loads. The list of script
 * handles they need is written to build/*.asset.php.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath( new URL( '..', import.meta.url ) );
const out = process.env.BUILD_DIR || `${ root }build`;
const react = {
	react: [ 'react', 'React' ],
	'react-dom': [ 'react-dom', 'ReactDOM' ],
	'react/jsx-runtime': [ 'react-jsx-runtime', 'ReactJSXRuntime' ],
};

const externals = ( name ) => ( {
	name: 'wordpress-externals',
	setup( build ) {
		const handles = new Set();
		build.onStart( () => handles.clear() );
		build.onResolve(
			{ filter: /^(@wordpress\/|react$|react-dom$|react\/jsx-runtime$)/ },
			( { path } ) => ( { path, namespace: 'wordpress' } )
		);
		build.onLoad(
			{ filter: /.*/, namespace: 'wordpress' },
			( { path } ) => {
				const short = path.replace( '@wordpress/', '' );
				const [ handle, global ] = react[ path ] ?? [
					`wp-${ short }`,
					`wp.${ short.replace( /-([a-z0-9])/g, ( _, letter ) =>
						letter.toUpperCase()
					) }`,
				];
				handles.add( handle );
				return { contents: `module.exports = window.${ global };` };
			}
		);
		build.onEnd( async ( result ) => {
			if ( result.errors.length ) {
				return;
			}
			const hash = createHash( 'sha256' );
			for ( const file of [ `${ name }.js`, `${ name }.css` ] ) {
				hash.update( await readFile( `${ out }/${ file }` ) );
			}
			await writeFile(
				`${ out }/${ name }.asset.php`,
				`<?php return array( 'dependencies' => array( ${ [ ...handles ]
					.sort()
					.map( ( handle ) => `'${ handle }'` )
					.join( ', ' ) } ), 'version' => '${ hash
					.digest( 'hex' )
					.slice( 0, 20 ) }' );\n`
			);
		} );
	},
} );

/** Stands in for a converter part that is not written yet. It always throws. */
const missingCore = {
	name: 'missing-core',
	setup( build ) {
		build.onResolve( { filter: /\/core\/[\w-]+\.ts$/ }, ( args ) => {
			const path = resolve( args.resolveDir, args.path );
			return existsSync( path )
				? undefined
				: { path, namespace: 'missing-core' };
		} );
		build.onLoad(
			{ filter: /.*/, namespace: 'missing-core' },
			( { path } ) => ( {
				contents: `const missing = () => { throw new Error( 'Missing: ${ path }' ); };
export { missing as toWordPress, missing as fromWordPress, missing as resolveAll };`,
				warnings: [ { text: `Not written yet: ${ path }` } ],
			} )
		);
	},
};

const options = ( name, entry ) => ( {
	entryPoints: [ `${ root }src/editor/${ entry }` ],
	outfile: `${ out }/${ name }.js`,
	bundle: true,
	minify: true,
	sourcemap: 'linked',
	format: 'iife',
	target: 'es2022',
	jsx: 'automatic',
	plugins: [ externals( name ), missingCore ],
	logLevel: 'info',
} );
const bundles = [
	options( 'editor', 'index.tsx' ),
	options( 'canvas', 'canvas.tsx' ),
];

await mkdir( out, { recursive: true } );
for ( const bundle of bundles ) {
	if ( process.argv.includes( '--watch' ) ) {
		await ( await esbuild.context( bundle ) ).watch();
	} else {
		await esbuild.build( bundle );
	}
}
