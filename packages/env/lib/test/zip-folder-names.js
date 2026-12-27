import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const postProcessConfig = require( '../config/post-process-config' );
const {
	saveZipFolderName,
	applyZipFolderNames,
} = require( '../zip-folder-names' );

it( 'names the sources of each environment separately', async () => {
	const root = await mkdtemp( path.join( tmpdir(), 'wp-env-names-' ) );
	try {
		const source = { type: 'zip', path: path.join( root, 'from-url' ) };
		await saveZipFolderName( source, 'my-plugin' );
		const config = await postProcessConfig( {
			pluginSources: [ source ],
			env: {
				development: {
					port: 8888,
					mappings: { 'wp-content/plugins/my-plugin': {} },
				},
				tests: { port: 8889 },
			},
		} );
		await applyZipFolderNames( config );

		const { development, tests } = config.env;
		// Only the development environment has a conflicting mapping.
		expect( development.pluginSources[ 0 ].basename ).toBe( 'from-url' );
		expect( tests.pluginSources[ 0 ].basename ).toBe( 'my-plugin' );
	} finally {
		await rm( root, { recursive: true, force: true } );
	}
} );
