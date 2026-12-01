import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rimrafSync } from 'rimraf';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire( import.meta.url );

const configDirectory = path.resolve(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..'
);

describe( 'shipped configs', () => {
	it( 'inlines the npm-package-json-lint preset instead of extending it', () => {
		const config = require(
			path.join( configDirectory, 'npmpackagejsonlint.js' )
		);

		expect( config ).not.toHaveProperty( 'extends' );
		expect( config ).toEqual(
			require( '@wordpress/npm-package-json-lint-config' )
		);
	} );

	describe( 'Playwright test discovery', () => {
		const playwrightPath = require.resolve( '@playwright/test' );
		const playwrightCli = require.resolve( '@playwright/test/cli' );
		const baseConfigPath = path.join(
			configDirectory,
			'playwright.config.js'
		);
		const fallbackConfigPath = path.join(
			configDirectory,
			'playwright-fallback.config.js'
		);
		let projectDirectory;

		const writeFile = ( relativePath, contents ) => {
			const filePath = path.join( projectDirectory, relativePath );
			fs.mkdirSync( path.dirname( filePath ), { recursive: true } );
			fs.writeFileSync( filePath, contents );
		};

		const writeSpec = ( relativePath, title ) =>
			writeFile(
				relativePath,
				`const { test } = require( ${ JSON.stringify( playwrightPath ) } );\n` +
					`test( ${ JSON.stringify( title ) }, async () => {} );\n`
			);

		// Lists the tests with the real Playwright CLI. Listing neither starts
		// a browser or the web server nor runs the global setup.
		const listTests = ( configArg ) => {
			const result = spawnSync(
				process.execPath,
				[
					playwrightCli,
					'test',
					'--list',
					'--reporter=json',
					'--config',
					configArg,
				],
				{ cwd: projectDirectory, encoding: 'utf8' }
			);
			expect( result.stderr ).toBe( '' );
			expect( result.status ).toBe( 0 );

			const titles = [];
			const collect = ( suite ) => {
				suite.specs?.forEach( ( spec ) => titles.push( spec.title ) );
				suite.suites?.forEach( collect );
			};
			JSON.parse( result.stdout ).suites.forEach( collect );
			return titles;
		};

		beforeEach( () => {
			projectDirectory = fs.mkdtempSync(
				path.join( os.tmpdir(), 'wp-scripts-playwright-' )
			);
			// Distinct names make a test found in the wrong folder obvious.
			writeSpec( 'specs/root.spec.js', 'root specs test' );
			writeSpec( 'e2e/specs/nested.spec.js', 'e2e specs test' );
		} );

		afterEach( () => {
			rimrafSync( projectDirectory );
		} );

		it( 'finds the tests in the project specs folder with the fallback config', () => {
			expect( listTests( fallbackConfigPath ) ).toEqual( [
				'root specs test',
			] );
		} );

		it( 'finds the tests next to a nested config that re-exports the base config', () => {
			writeFile(
				'e2e/playwright.config.js',
				`module.exports = require( ${ JSON.stringify(
					baseConfigPath
				) } );\n`
			);

			expect( listTests( 'e2e/playwright.config.js' ) ).toEqual( [
				'e2e specs test',
			] );
		} );
	} );
} );
