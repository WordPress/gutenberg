import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const scriptPath = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..',
	'plugin-zip.js'
);

describe( 'plugin-zip script', () => {
	let pluginPath;

	beforeEach( () => {
		pluginPath = fs.mkdtempSync(
			path.join( os.tmpdir(), 'wp-scripts-plugin-zip-' )
		);
	} );

	afterEach( () => {
		fs.rmSync( pluginPath, { recursive: true, force: true } );
	} );

	/**
	 * Creates a plugin with the given files, and returns the files in its zip.
	 *
	 * @param {Object}   packageJson The contents of the plugin's `package.json`.
	 * @param {string[]} files       The paths of the files to create.
	 * @return {string[]} The sorted paths of the files in the zip.
	 */
	function zipPlugin( packageJson, files ) {
		fs.writeFileSync(
			path.join( pluginPath, 'package.json' ),
			JSON.stringify( packageJson )
		);
		for ( const file of files ) {
			const filePath = path.join( pluginPath, file );
			fs.mkdirSync( path.dirname( filePath ), { recursive: true } );
			fs.writeFileSync( filePath, 'content' );
		}

		execFileSync( process.execPath, [ scriptPath ], { cwd: pluginPath } );

		return new AdmZip(
			path.join( pluginPath, `${ packageJson.name }.zip` )
		)
			.getEntries()
			.map( ( { entryName } ) => entryName )
			.sort();
	}

	it( 'includes only the default files when there is no `files` field', () => {
		expect(
			zipPlugin( { name: 'my-plugin' }, [
				'my-plugin.php',
				'build/index.js',
				'includes/functions.php',
				'node_modules/dependency/index.js',
				'patterns/hero.php',
				'src/index.js',
				'templates/emails/welcome.php',
				'templates/single-book.html',
			] )
		).toEqual( [
			'my-plugin/build/index.js',
			'my-plugin/includes/functions.php',
			'my-plugin/my-plugin.php',
			'my-plugin/patterns/hero.php',
			'my-plugin/templates/emails/welcome.php',
			'my-plugin/templates/single-book.html',
		] );
	} );

	it( 'uses the `files` field instead of the default files', () => {
		const files = zipPlugin(
			{ name: 'my-plugin', version: '1.0.0', files: [ 'custom' ] },
			[ 'custom/file.php', 'templates/single-book.html' ]
		);

		expect( files ).toContain( 'my-plugin/custom/file.php' );
		expect( files ).not.toContain( 'my-plugin/templates/single-book.html' );
	} );
} );
