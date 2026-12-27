import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const require = createRequire( import.meta.url );
const childProcess = require( 'child_process' );
const AdmZip = require( 'adm-zip' );
const yaml = require( 'js-yaml' );
const { v2: dockerCompose } = require( 'docker-compose' );
const wordpress = require( '../wordpress' );
// The config binds this when it is loaded, and it needs the internet.
wordpress.getLatestWordPressVersion = async () => '100.0.0';
const { loadConfig } = require( '../config' );
const dockerWordPress = require( '../runtime/docker/wordpress' );
const runtimePath = require.resolve( '../runtime/docker' );
const phpunitPath = require.resolve( '../runtime/docker/download-wp-phpunit' );

describe( 'DockerRuntime.start', () => {
	let root;
	let server;
	let downloads;

	beforeEach( async () => {
		root = await mkdtemp( path.join( tmpdir(), 'wp-env-start-' ) );
		vi.stubEnv( 'WP_ENV_HOME', path.join( root, 'home' ) );

		downloads = 0;
		const zip = new AdmZip();
		zip.addFile( 'my-plugin/my-plugin.php', Buffer.from( '<?php' ) );
		server = createServer( ( request, response ) => {
			downloads++;
			response.end( zip.toBuffer() );
		} );
		await new Promise( ( resolve ) =>
			server.listen( 0, '127.0.0.1', resolve )
		);

		await mkdir( path.join( root, 'core' ) );
		await writeFile(
			path.join( root, '.wp-env.json' ),
			JSON.stringify( {
				testsEnvironment: false,
				core: './core',
				plugins: [
					`http://127.0.0.1:${ server.address().port }/from-url.zip`,
				],
			} )
		);

		for ( const method of [ 'down', 'pullAll', 'upMany', 'buildOne' ] ) {
			vi.spyOn( dockerCompose, method ).mockResolvedValue( undefined );
		}
		vi.spyOn( dockerCompose, 'port' ).mockResolvedValue( {
			out: '0.0.0.0:3306',
		} );
		vi.spyOn( childProcess, 'exec' ).mockImplementation(
			( command, callback ) => callback( null, '', '' )
		);
		vi.spyOn( wordpress, 'canAccessWPORG' ).mockResolvedValue( true );
		vi.spyOn( wordpress, 'readWordPressVersion' ).mockResolvedValue( '' );
		for ( const method of [
			'setupWordPressDirectories',
			'configureWordPress',
		] ) {
			vi.spyOn( dockerWordPress, method ).mockResolvedValue( undefined );
		}
		// The runtime binds the helpers when it is loaded, so load it after
		// the spies are in place.
		delete require.cache[ runtimePath ];
		require.cache[ phpunitPath ] = { exports: async () => {} };
	} );

	afterEach( async () => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		delete require.cache[ runtimePath ];
		delete require.cache[ phpunitPath ];
		await new Promise( ( resolve ) => server.close( resolve ) );
		await rm( root, { recursive: true, force: true } );
	} );

	it( 'mounts a plugin under the name of the folder in its ZIP file, also when starting again', async () => {
		const DockerRuntime = require( runtimePath );
		for ( let i = 0; i < 2; i++ ) {
			const config = await loadConfig( root );
			await new DockerRuntime().start( config, {
				spinner: { info: () => {} },
				update: false,
			} );
			const { services } = yaml.load(
				await readFile( config.dockerComposeConfigPath, 'utf8' )
			);
			expect( services.wordpress.volumes ).toContainEqual(
				expect.stringMatching( /\/wp-content\/plugins\/my-plugin$/ )
			);
		}
		// The second start uses the files from the first one.
		expect( downloads ).toBe( 1 );
	} );
} );
