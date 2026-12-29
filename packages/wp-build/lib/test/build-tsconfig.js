import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildWithConcurrency } from '../build-concurrency.mjs';

/**
 * Write files under a directory, creating their parent directories.
 *
 * @param {string}                 dir   Directory to write to.
 * @param {Record<string, string>} files File contents by relative path.
 */
async function writeFiles( dir, files ) {
	for ( const [ file, contents ] of Object.entries( files ) ) {
		const filePath = path.join( dir, file );
		await mkdir( path.dirname( filePath ), { recursive: true } );
		await writeFile( filePath, contents );
	}
}

describe( 'buildWithConcurrency()', () => {
	let projectDir;

	beforeEach( async () => {
		projectDir = await mkdtemp( path.join( os.tmpdir(), 'wp-build-' ) );
	} );

	afterEach( async () => {
		await rm( projectDir, { recursive: true, force: true } );
	} );

	it( "ignores the project's tsconfig.json custom conditions", async () => {
		await writeFiles( projectDir, {
			'tsconfig.json': JSON.stringify( {
				compilerOptions: {
					// Rolldown applies a tsconfig only to the files it includes.
					allowJs: true,
					customConditions: [ 'project:src' ],
				},
			} ),
			'index.js': "export { value } from 'dependency';",
			'node_modules/dependency/package.json': JSON.stringify( {
				name: 'dependency',
				exports: {
					'.': {
						'project:src': './src/index.js',
						default: './build-module/index.js',
					},
				},
			} ),
			'node_modules/dependency/src/index.js':
				"import './style.scss';\nexport const value = 'source';",
			'node_modules/dependency/src/style.scss': '$color: red;',
			'node_modules/dependency/build-module/index.js':
				"export const value = 'build';",
		} );

		const { output } = await buildWithConcurrency( {
			cwd: projectDir,
			input: path.join( projectDir, 'index.js' ),
			logLevel: 'silent',
			resolve: { conditionNames: [ 'module', 'browser', 'default' ] },
			write: false,
		} );

		expect( output[ 0 ].code ).toContain( '"build"' );
		expect( output[ 0 ].code ).not.toContain( '"source"' );
	} );
} );
