import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { expect, onTestFinished, test } from 'vitest';

test( 'resolves relative assets from the CSS module that declares them', async () => {
	const root = await mkdtemp( join( tmpdir(), 'wp-css-modules-' ) );
	onTestFinished( () => rm( root, { recursive: true, force: true } ) );

	const shared = join( root, 'shared' );
	await mkdir( shared );
	await Promise.all( [
		writeFile(
			join( root, 'index.html' ),
			'<script type="module" src="/index.js"></script>'
		),
		writeFile(
			join( root, 'index.js' ),
			"import styles from './local.module.css'; document.body.className = styles.local;"
		),
		writeFile(
			join( root, 'local.module.css' ),
			'.local { composes: shared from "./shared/shared.module.css"; mask-image: url("./local.svg"); }'
		),
		writeFile(
			join( shared, 'shared.module.css' ),
			'.shared { background-image: url("./shared.svg"); }'
		),
		writeFile(
			join( root, 'local.svg' ),
			'<svg xmlns="http://www.w3.org/2000/svg"><title>Local</title></svg>'
		),
		writeFile(
			join( shared, 'shared.svg' ),
			'<svg xmlns="http://www.w3.org/2000/svg"><title>Shared</title></svg>'
		),
	] );

	const result = await build( {
		root,
		configFile: false,
		logLevel: 'error',
		build: {
			write: false,
			assetsInlineLimit: 0,
			rolldownOptions: { output: { assetFileNames: '[name][extname]' } },
		},
	} );
	if ( ! ( 'output' in result ) ) {
		throw new Error( 'Expected a single Vite build output.' );
	}
	const { output } = result;
	const css = output
		.filter( ( item ) => item.type === 'asset' )
		.find( ( asset ) => asset.fileName.endsWith( '.css' ) );

	expect( css?.source ).toContain( 'mask-image:url(/local.svg)' );
	expect( css?.source ).toContain( 'background-image:url(/shared.svg)' );
	expect( output.map( ( asset ) => asset.fileName ) ).toEqual(
		expect.arrayContaining( [ 'local.svg', 'shared.svg' ] )
	);
} );
