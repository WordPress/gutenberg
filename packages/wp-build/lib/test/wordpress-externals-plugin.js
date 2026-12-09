import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createWordpressExternalsPlugin } from '../wordpress-externals-plugin.mjs';

describe( 'wordpress-externals-plugin', () => {
	let outputDir;

	beforeEach( async () => {
		outputDir = await mkdtemp(
			path.join( tmpdir(), 'wp-build-externals-' )
		);
		await writeFile(
			path.join( outputDir, 'index.min.js' ),
			'console.log( 1 );'
		);
	} );

	afterEach( async () => {
		await rm( outputDir, { recursive: true, force: true } );
	} );

	it( 'writes an asset file that exits right away when accessed directly', async () => {
		const plugin = createWordpressExternalsPlugin(
			'@wordpress',
			'wp',
			{},
			'wp'
		)( 'index.min' );

		await plugin.writeBundle( { dir: outputDir } );

		const asset = await readFile(
			path.join( outputDir, 'index.min.asset.php' ),
			'utf8'
		);
		expect( asset ).toMatch(
			/^<\?php\nif \( ! defined\( 'ABSPATH' \) \) \{\n\texit;\n\}\n\nreturn array\(/
		);
	} );
} );
