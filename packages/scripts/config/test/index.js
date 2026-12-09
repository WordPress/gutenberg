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
		const binPath = path.join(
			configDirectory,
			'..',
			'bin',
			'wp-scripts.js'
		);
		const playwrightPath = require.resolve( '@playwright/test' );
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

		// Runs the real `wp-scripts test-e2e --list`, so the CLI's choice of
		// config is covered too. Listing starts no browser or web server.
		const listTestsFrom = ( directory, ...args ) => {
			const result = spawnSync(
				process.execPath,
				[ binPath, 'test-e2e', '--list', ...args ],
				{
					cwd: directory,
					encoding: 'utf8',
					env: {
						...process.env,
						PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
						// Skips reading the wp-env config.
						WP_BASE_URL: 'http://localhost:8889',
					},
				}
			);
			return result.stdout + result.stderr;
		};

		const listTests = ( ...args ) =>
			listTestsFrom( projectDirectory, ...args );

		beforeEach( () => {
			projectDirectory = fs.mkdtempSync(
				path.join( os.tmpdir(), 'wp-scripts-playwright-' )
			);
			writeFile( 'package.json', '{}' );
			// Distinct names make a test found in the wrong folder obvious.
			writeSpec( 'specs/root.spec.js', 'root specs test' );
			writeSpec( 'e2e/specs/nested.spec.js', 'e2e specs test' );
		} );

		afterEach( () => {
			rimrafSync( projectDirectory );
		} );

		it(
			'finds the tests in the project specs folder without a config',
			{ timeout: 30_000 },
			() => {
				const output = listTests();

				expect( output ).toContain( 'root specs test' );
				expect( output ).not.toContain( 'e2e specs test' );
			}
		);

		it(
			'finds the tests in the project specs folder when run from a subfolder',
			{ timeout: 30_000 },
			() => {
				const subfolder = path.join( projectDirectory, 'tests' );
				fs.mkdirSync( subfolder );

				const output = listTestsFrom( subfolder );

				expect( output ).toContain( 'root specs test' );
				expect( output ).not.toContain( 'e2e specs test' );
			}
		);

		it(
			'finds the tests next to a nested config that re-exports the default',
			{ timeout: 30_000 },
			() => {
				writeFile(
					'e2e/playwright.config.js',
					`module.exports = require( ${ JSON.stringify(
						path.join( configDirectory, 'playwright.config.js' )
					) } );\n`
				);

				const output = listTests( '--config=e2e/playwright.config.js' );

				expect( output ).toContain( 'e2e specs test' );
				expect( output ).not.toContain( 'root specs test' );
			}
		);
	} );
} );
