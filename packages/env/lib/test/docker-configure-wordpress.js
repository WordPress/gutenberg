import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const require = createRequire( import.meta.url );
const { v2: dockerCompose } = require( 'docker-compose' );
const { configureWordPress } = require( '../runtime/docker/wordpress' );

/**
 * Builds the smallest config object `configureWordPress` needs.
 *
 * @param {Object} environmentConfig Environment options to override.
 * @return {Object} A wp-env config object.
 */
function buildConfig( environmentConfig = {} ) {
	return {
		name: 'my-project',
		dockerComposeConfigPath: '/unused/docker-compose.yml',
		debug: false,
		env: {
			development: {
				multisite: false,
				siteTitle: null,
				adminEmail: 'wordpress@example.com',
				pluginSources: [],
				config: { WP_SITEURL: 'http://localhost:8888' },
				...environmentConfig,
			},
		},
	};
}

/**
 * Returns the `wp core install` command from the batch that was run.
 *
 * @return {string} The install command.
 */
function getInstallCommand() {
	const [ , [ , , script ] ] = dockerCompose.run.mock.calls[ 0 ];
	return script
		.split( ' && ' )
		.find( ( command ) => command.startsWith( 'wp core ' ) );
}

describe( 'configureWordPress', () => {
	beforeEach( () => {
		vi.spyOn( dockerCompose, 'run' ).mockResolvedValue( undefined );
		vi.spyOn( dockerCompose, 'exec' ).mockResolvedValue( undefined );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'installs with the configured site title and admin email', async () => {
		await configureWordPress(
			'development',
			buildConfig( {
				siteTitle: 'Development',
				adminEmail: 'admin@wpenv.com',
			} ),
			{ info: vi.fn() }
		);

		const installCommand = getInstallCommand();
		expect( installCommand ).toContain( '--title="Development"' );
		expect( installCommand ).toContain( '--admin_email="admin@wpenv.com"' );
	} );

	it( 'falls back to the project name and the default admin email', async () => {
		await configureWordPress( 'development', buildConfig(), {
			info: vi.fn(),
		} );

		const installCommand = getInstallCommand();
		expect( installCommand ).toContain( '--title="my-project"' );
		expect( installCommand ).toContain(
			'--admin_email="wordpress@example.com"'
		);
	} );

	// Double quotes carry a title with spaces and apostrophes through the
	// shell. A title containing `$` or `"` is not supported.
	it.each( [ 'My Project', "Ella's Blog" ] )(
		'passes the site title %j to the shell unchanged',
		async ( siteTitle ) => {
			await configureWordPress(
				'development',
				buildConfig( { siteTitle } ),
				{ info: vi.fn() }
			);

			// Ask the shell itself what arguments it would run `wp` with.
			const { stdout } = spawnSync(
				'bash',
				[
					'-c',
					getInstallCommand().replace(
						/^wp core [a-z-]+/,
						`printf '%s\\0'`
					),
				],
				{ encoding: 'utf8' }
			);

			expect( stdout.split( '\0' ) ).toContain(
				`--title=${ siteTitle }`
			);
		}
	);
} );
