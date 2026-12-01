import { spawnSync } from 'node:child_process';
import { error as writeError } from 'node:console';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { runBundledChecks } from '../lib/bundled-packages.ts';
import { getDepsToBundle } from '../lib/dependency-extraction.ts';
import { createArtifactStore } from '../lib/npm-artifacts.ts';

vi.mock( import( 'node:child_process' ), () => ( { spawnSync: vi.fn() } ) );
vi.mock( import( 'node:console' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	error: vi.fn(),
} ) );
vi.mock( import( '../lib/dependency-extraction.ts' ), () => ( {
	getDepsToBundle: vi.fn(),
} ) );
vi.mock( import( '../lib/npm-artifacts.ts' ), () => ( {
	createArtifactStore: vi.fn(),
} ) );

it( 'runs the latest stable release of each bundled package with its own report and continues after failures', async () => {
	const root = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	vi.stubEnv( 'INIT_CWD', root );
	try {
		vi.mocked( getDepsToBundle ).mockReturnValue(
			new Set( [
				'@wordpress/last',
				'@wordpress/first/wp',
				'@wordpress/first',
				'@wordpress/gap',
			] )
		);
		vi.mocked( createArtifactStore ).mockReturnValue( {
			registry: async ( name ) => {
				const versions = [ '2.0.0-beta.1' ];
				if ( name !== '@wordpress/gap' ) {
					versions.push( '1.0.0', '1.1.0' );
				}
				return {
					versions: Object.fromEntries(
						versions.map( ( version ) => [ version, {} ] )
					),
				};
			},
			package: vi.fn(),
		} );
		vi.mocked( spawnSync, { partial: true } )
			.mockReturnValueOnce( { status: 1 } )
			.mockReturnValueOnce( { status: 0 } );

		expect(
			await runBundledChecks( {
				cache: 'cache',
				reportDirectory: 'peer reports',
			} )
		).toBe( 2 );

		const checker = fileURLToPath(
			new URL( '../index.ts', import.meta.url )
		);
		const reports = join( root, 'peer reports' );
		expect( existsSync( reports ) ).toBe( true );
		expect( spawnSync ).toHaveBeenCalledTimes( 2 );
		for ( const name of [ 'first', 'last' ] ) {
			expect( spawnSync ).toHaveBeenCalledWith(
				process.execPath,
				[
					checker,
					'--package',
					`@wordpress/${ name }@1.1.0`,
					'--cache',
					join( root, 'cache' ),
					'--report',
					join( reports, `${ name }.json` ),
				],
				{ stdio: 'inherit' }
			);
		}
		expect( writeError ).toHaveBeenCalledWith(
			'Could not check @wordpress/gap. No stable npm release found for @wordpress/gap.'
		);
	} finally {
		vi.unstubAllEnvs();
		rmSync( root, { recursive: true, force: true } );
	}
} );
