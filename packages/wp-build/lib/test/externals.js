import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it, onTestFinished } from 'vitest';

const WP_BUILD = fileURLToPath( new URL( '../build.mjs', import.meta.url ) );

// `@acme/data` is not installed: the build only resolves it as an external.
const SOURCE = "import { select } from '@acme/data';\nselect();\n";

/**
 * Build a plugin with one script and one route, which is a script module.
 *
 * @param {Object} externals The `wpPlugin.externals` configuration.
 * @return {Promise<string>} Path to the build directory.
 */
async function buildPlugin( externals ) {
	const rootDir = await mkdtemp(
		path.join( os.tmpdir(), 'wp-build-externals-' )
	);
	onTestFinished( () => rm( rootDir, { recursive: true, force: true } ) );

	const files = {
		'package.json': JSON.stringify( {
			name: 'my-plugin',
			private: true,
			wpPlugin: {
				name: 'my-plugin',
				scriptGlobal: 'myPlugin',
				packageNamespace: 'my-plugin',
				pages: [ 'my-page' ],
				externals,
			},
		} ),
		'packages/script/package.json': JSON.stringify( {
			name: '@my-plugin/script',
			version: '1.0.0',
			main: 'build/index.cjs',
			module: 'build-module/index.mjs',
			wpScript: true,
		} ),
		'packages/script/src/index.js': SOURCE,
		'routes/home/package.json': JSON.stringify( {
			route: { path: '/', page: 'my-page' },
		} ),
		'routes/home/stage.js': `${ SOURCE }export const stage = () => null;\n`,
	};
	for ( const [ file, content ] of Object.entries( files ) ) {
		const filePath = path.join( rootDir, file );
		await mkdir( path.dirname( filePath ), { recursive: true } );
		await writeFile( filePath, content );
	}

	await promisify( execFile )( process.execPath, [ WP_BUILD ], {
		cwd: rootDir,
	} );

	return path.join( rootDir, 'build' );
}

describe( 'wpPlugin.externals', () => {
	it( 'reads the package from its script global in scripts and routes', async () => {
		const buildDir = await buildPlugin( {
			'@acme/data': { handle: 'acme-data', global: 'acme.data' },
		} );

		for ( const bundle of [
			'scripts/script/index.min',
			'routes/home/content.min',
		] ) {
			const code = await readFile(
				path.join( buildDir, `${ bundle }.js` ),
				'utf8'
			);
			const asset = await readFile(
				path.join( buildDir, `${ bundle }.asset.php` ),
				'utf8'
			);

			expect( code ).toContain( 'window.acme.data' );
			expect( code ).not.toContain( '@acme/data' );
			expect( asset ).toContain( "'dependencies' => array('acme-data')" );
		}
	}, 30_000 );

	it( 'fails the build when an entry lacks a global', async () => {
		await expect(
			buildPlugin( { '@acme/data': { handle: 'acme-data' } } )
		).rejects.toThrow(
			'"@acme/data" needs both a "handle" and a "global"'
		);
	}, 30_000 );
} );
