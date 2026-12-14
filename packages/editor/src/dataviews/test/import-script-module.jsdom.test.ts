import { afterEach, describe, expect, it } from 'vitest';
import { importScriptModule } from '../import-script-module';

describe( 'importScriptModule', () => {
	afterEach( () => {
		document.head.innerHTML = '';
		document.body.innerHTML = '';
	} );

	it( 'rethrows the original error when nothing precedes the import map', async () => {
		document.head.innerHTML = '<script type="importmap">{}</script>';

		await expect(
			importScriptModule( '@wordpress/not-a-module/x' )
		).rejects.not.toThrow( /import map is ignored/ );
	} );

	it( 'names the script module that loads before the import map', async () => {
		document.head.innerHTML =
			'<script type="module" id="early"></script><script type="importmap">{}</script>';

		await expect(
			importScriptModule( '@wordpress/not-a-module/x' )
		).rejects.toThrow(
			/import map is ignored by the browser: the inline script module `#early`/
		);
	} );

	it( 'names a module preload that comes before the import map', async () => {
		document.head.innerHTML =
			'<link rel="modulepreload" href="/early.js"><script type="importmap">{}</script>';

		await expect(
			importScriptModule( '@wordpress/not-a-module/x' )
		).rejects.toThrow( /`\/early\.js` loads before it/ );
	} );

	it( 'ignores modules that come after the import map', async () => {
		document.head.innerHTML =
			'<script type="importmap">{}</script><script type="module" id="late"></script>';

		await expect(
			importScriptModule( '@wordpress/not-a-module/x' )
		).rejects.not.toThrow( /import map is ignored/ );
	} );
} );
