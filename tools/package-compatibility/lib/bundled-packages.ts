import { spawnSync } from 'node:child_process';
import { error as writeError } from 'node:console';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';
import {
	dependencyName,
	isWordPressPackageName,
} from './analysis/module-resolution.ts';
import { getDepsToBundle } from './dependency-extraction.ts';
import { createArtifactStore } from './npm-artifacts.ts';

export async function runBundledChecks( {
	cache,
	reportDirectory,
}: {
	cache?: string;
	reportDirectory?: string;
} ): Promise< number > {
	const workingDirectory = process.env.INIT_CWD ?? process.cwd();
	const scratch = mkdtempSync(
		join( tmpdir(), 'wp-package-compatibility-' )
	);
	try {
		const cacheDirectory = cache
			? resolve( workingDirectory, cache )
			: join( scratch, 'cache' );
		const reports =
			reportDirectory && resolve( workingDirectory, reportDirectory );
		if ( reports ) {
			mkdirSync( reports, { recursive: true } );
		}
		const checker = fileURLToPath(
			new URL( '../index.ts', import.meta.url )
		);
		const store = createArtifactStore( cacheDirectory, scratch );
		const names = [ ...getDepsToBundle() ]
			.map( ( request ) => dependencyName( request ) ?? '' )
			.filter( isWordPressPackageName )
			.sort();
		let exitCode = 0;
		for ( const name of new Set( names ) ) {
			try {
				const { versions } = await store.registry( name );
				const version = semver.maxSatisfying(
					Object.keys( versions ),
					'*'
				);
				if ( ! version ) {
					throw new Error(
						`No stable npm release found for ${ name }.`
					);
				}
				const args = [
					checker,
					'--package',
					`${ name }@${ version }`,
					'--cache',
					cacheDirectory,
				];
				if ( reports ) {
					const filename =
						name.slice( '@wordpress/'.length ) + '.json';
					args.push( '--report', join( reports, filename ) );
				}
				const result = spawnSync( process.execPath, args, {
					stdio: 'inherit',
				} );
				if ( result.error ) {
					throw result.error;
				}
				if ( result.signal ) {
					throw new Error(
						`The checker exited with ${ result.signal }.`
					);
				}
				const { status } = result;
				exitCode = Math.max(
					exitCode,
					status === 0 || status === 1 ? status : 2
				);
			} catch ( error ) {
				const message =
					error instanceof Error ? error.message : String( error );
				writeError( `Could not check ${ name }. ${ message }` );
				exitCode = 2;
			}
		}
		return exitCode;
	} finally {
		rmSync( scratch, { recursive: true, force: true } );
	}
}
