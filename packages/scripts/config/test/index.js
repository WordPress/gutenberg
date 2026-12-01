import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

	describe( 'playwright.config.js testDir', () => {
		const configPath = path.join( configDirectory, 'playwright.config.js' );
		const envKeys = [
			'WP_SCRIPTS_BUNDLED_PLAYWRIGHT_CONFIG',
			'WP_ARTIFACTS_PATH',
			'STORAGE_STATE_PATH',
		];
		let originalEnv;

		// The config is CommonJS and reads the environment when it is loaded,
		// so load a fresh copy each time instead of reusing the cached module.
		const loadConfig = () => {
			delete require.cache[ configPath ];
			try {
				return require( configPath );
			} finally {
				delete require.cache[ configPath ];
			}
		};

		beforeEach( () => {
			originalEnv = Object.fromEntries(
				envKeys.map( ( key ) => [ key, process.env[ key ] ] )
			);
		} );

		afterEach( () => {
			for ( const key of envKeys ) {
				if ( originalEnv[ key ] === undefined ) {
					delete process.env[ key ];
				} else {
					process.env[ key ] = originalEnv[ key ];
				}
			}
		} );

		it( 'resolves from the project root when the bundled config is selected', () => {
			process.env.WP_SCRIPTS_BUNDLED_PLAYWRIGHT_CONFIG = '1';

			expect( loadConfig().testDir ).toBe(
				path.join( process.cwd(), 'specs' )
			);
		} );

		it( 'stays relative to the config file otherwise', () => {
			delete process.env.WP_SCRIPTS_BUNDLED_PLAYWRIGHT_CONFIG;

			expect( loadConfig().testDir ).toBe( './specs' );
		} );
	} );
} );
