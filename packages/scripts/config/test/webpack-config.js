import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require = createRequire( import.meta.url );

const webpackBinPath = require.resolve( 'webpack/bin/webpack.js' );
const webpackConfigPath = require.resolve( '../webpack.config.js' );

describe( 'webpack config', () => {
	describe( 'watching with experimental modules', () => {
		let projectDirectory;
		let watcher;

		const writeFile = ( relativePath, contents ) => {
			const filePath = path.join( projectDirectory, relativePath );
			fs.mkdirSync( path.dirname( filePath ), { recursive: true } );
			fs.writeFileSync( filePath, contents );
		};

		const writeBlockJson = ( name ) =>
			writeFile(
				`src/${ name }/block.json`,
				JSON.stringify( {
					name: `test/${ name }`,
					viewScriptModule: 'file:./view.js',
				} )
			);

		const writeView = ( name ) =>
			writeFile( `src/${ name }/view.js`, `console.log( '${ name }' );` );

		const getBuiltFiles = () =>
			fs.globSync( 'build/**/*.js', { cwd: projectDirectory } );
		const builtView = ( name ) => path.join( 'build', name, 'view.js' );

		// Waits for a file rather than for a fixed time.
		const waitOptions = { timeout: 30_000, interval: 100 };

		beforeEach( async () => {
			projectDirectory = fs.mkdtempSync(
				path.join( os.tmpdir(), 'wp-scripts-webpack-' )
			);
			writeFile( 'package.json', '{}' );
			writeBlockJson( 'existing' );
			writeView( 'existing' );
			writeBlockJson( 'without-view' );

			// Runs what `wp-scripts start` spawns, without the parent process
			// in between, so that stopping it leaves no orphan behind.
			watcher = spawn(
				process.execPath,
				[ webpackBinPath, 'watch', '--config', webpackConfigPath ],
				{
					cwd: projectDirectory,
					env: { ...process.env, WP_EXPERIMENTAL_MODULES: 'true' },
					stdio: 'ignore',
				}
			);

			await vi.waitUntil(
				() => getBuiltFiles().includes( builtView( 'existing' ) ),
				waitOptions
			);

			// Lets any rebuild caused by the start itself finish. It would build
			// the added files even if nothing watched for them, and hide a bug.
			await setTimeout( 1000 );
		}, 40_000 );

		afterEach( async () => {
			if ( watcher.exitCode === null && watcher.signalCode === null ) {
				const exited = once( watcher, 'exit' );
				watcher.kill();
				await exited;
			}
			fs.rmSync( projectDirectory, {
				recursive: true,
				force: true,
				maxRetries: 5,
			} );
		} );

		it(
			'builds the view module of a block added after the watch started',
			{ timeout: 40_000 },
			async () => {
				writeView( 'added' );
				writeBlockJson( 'added' );

				await vi.waitFor(
					() =>
						expect( getBuiltFiles() ).toContain(
							builtView( 'added' )
						),
					waitOptions
				);
			}
		);

		it(
			'builds a view module file added after the watch started',
			{ timeout: 40_000 },
			async () => {
				writeView( 'without-view' );

				await vi.waitFor(
					() =>
						expect( getBuiltFiles() ).toContain(
							builtView( 'without-view' )
						),
					waitOptions
				);
			}
		);
	} );
} );
