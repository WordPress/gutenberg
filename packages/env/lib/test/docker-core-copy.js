import { createRequire } from 'node:module';
import {
	mkdtemp,
	mkdir,
	readFile,
	rm,
	stat,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const { setupWordPressDirectories } = require( '../runtime/docker/wordpress' );
let root;

afterEach( async () => {
	if ( root ) {
		await rm( root, { recursive: true, force: true } );
	}
} );

describe( 'WordPress directory setup', () => {
	it( 'merges core files while excluding configuration, dependencies and symlinks', async () => {
		root = await mkdtemp( path.join( tmpdir(), 'wp-env-copy-test-' ) );
		const source = path.join( root, 'source' );
		const destination = path.join( root, 'destination' );
		await mkdir( path.join( source, 'nested', '.git' ), {
			recursive: true,
		} );
		await mkdir( path.join( source, 'nested', 'node_modules' ) );
		await mkdir( destination );
		await writeFile( path.join( source, 'nested', 'core.php' ), 'new', {
			mode: 0o644,
		} );
		await writeFile(
			path.join( source, 'nested', 'wp-config.php' ),
			'source config'
		);
		await writeFile(
			path.join( source, 'nested', '.git', 'config' ),
			'git'
		);
		await writeFile(
			path.join( source, 'nested', 'node_modules', 'module' ),
			'module'
		);
		await symlink( 'core.php', path.join( source, 'nested', 'link' ) );
		await writeFile( path.join( source, 'fresh.php' ), 'fresh', {
			mode: 0o600,
		} );
		await writeFile(
			path.join( destination, 'mode-reference' ),
			'reference'
		);
		await mkdir( path.join( destination, 'nested' ) );
		await writeFile(
			path.join( destination, 'nested', 'core.php' ),
			'old',
			{ mode: 0o600 }
		);
		await writeFile(
			path.join( destination, 'nested', 'wp-config.php' ),
			'destination config'
		);
		await writeFile( path.join( destination, 'extra' ), 'keep' );
		const coreSource = { path: source, testsPath: destination };

		await setupWordPressDirectories( {
			env: { development: { coreSource }, tests: { coreSource } },
		} );

		expect(
			await readFile(
				path.join( destination, 'nested', 'core.php' ),
				'utf8'
			)
		).toBe( 'new' );
		expect(
			( await stat( path.join( destination, 'nested', 'core.php' ) ) )
				.mode % 0o1000
		).toBe( 0o600 );
		expect(
			await readFile(
				path.join( destination, 'nested', 'wp-config.php' ),
				'utf8'
			)
		).toBe( 'destination config' );
		expect(
			await readFile( path.join( destination, 'extra' ), 'utf8' )
		).toBe( 'keep' );
		expect(
			( await stat( path.join( destination, 'fresh.php' ) ) ).mode
		).toBe(
			( await stat( path.join( destination, 'mode-reference' ) ) ).mode
		);
		for ( const name of [ '.git', 'node_modules', 'link' ] ) {
			await expect(
				stat( path.join( destination, 'nested', name ) )
			).rejects.toMatchObject( { code: 'ENOENT' } );
		}
	} );
} );
