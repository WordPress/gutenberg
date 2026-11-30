import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'iframed service worker', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-iframed-service-worker'
		);
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-iframed-service-worker'
		);
	} );

	test( 'should load canvas styles through the service worker that controls the editor', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.visitAdminPage( 'index.php' );
		await page.evaluate( async () => {
			await window.navigator.serviceWorker.register(
				'admin-ajax.php?action=gutenberg_test_iframed_service_worker'
			);
			await window.navigator.serviceWorker.ready;
		} );
		await admin.createNewPost();

		await expect(
			page.evaluate( () => !! window.navigator.serviceWorker.controller )
		).resolves.toBe( true );
		await expect( editor.canvas.locator( 'body' ) ).toHaveCSS(
			'accent-color',
			'rgb(1, 2, 3)'
		);
	} );
} );
