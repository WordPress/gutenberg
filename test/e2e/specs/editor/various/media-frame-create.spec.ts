import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

type MediaFrameCounterWindow = Window & {
	wpMediaFrameCreateCount: number;
	wpMediaFrameOpenCount: number;
};

async function installMediaFrameCounter( page: Page ) {
	await page.evaluate( () => {
		const testWindow = window as unknown as MediaFrameCounterWindow;
		testWindow.wpMediaFrameCreateCount = 0;
		testWindow.wpMediaFrameOpenCount = 0;
		testWindow.wp.media.events.on(
			'editor:media-frame-create',
			( {
				frame,
			}: {
				frame: { on: ( event: string, callback: () => void ) => void };
			} ) => {
				testWindow.wpMediaFrameCreateCount++;
				frame.on( 'open', () => {
					testWindow.wpMediaFrameOpenCount++;
				} );
			}
		);
	} );

	return async ( createCount: number, openCount: number ) => {
		await expect
			.poll( () =>
				page.evaluate( () => {
					const testWindow =
						window as unknown as MediaFrameCounterWindow;
					return {
						create: testWindow.wpMediaFrameCreateCount,
						open: testWindow.wpMediaFrameOpenCount,
					};
				} )
			)
			.toEqual( { create: createCount, open: openCount } );
	};
}

test.describe( 'MediaUpload media frame announcements', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'announces each new media frame when reopening the image modal', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const imageBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Image',
		} );
		const mediaLibraryButton = imageBlock.getByRole( 'button', {
			name: 'Media Library',
		} );
		const expectCounts = await installMediaFrameCounter( page );

		await mediaLibraryButton.click();
		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();
		await expectCounts( 1, 1 );

		await modal.locator( '.media-modal-close' ).click();
		await expect( modal ).toHaveCount( 0 );

		await mediaLibraryButton.click();
		await expect( page.locator( '.media-modal' ) ).toBeVisible();
		await expectCounts( 2, 2 );
	} );

	test( 'announces one new media frame per gallery modal open', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/gallery' } );
		const mediaLibraryButton = editor.canvas.getByRole( 'button', {
			name: 'Media Library',
		} );
		const expectCounts = await installMediaFrameCounter( page );

		await mediaLibraryButton.click();
		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();
		await expect( modal.locator( '.media-frame-title' ) ).toHaveText(
			/create gallery/i
		);
		await expectCounts( 1, 1 );

		await modal.locator( '.media-modal-close' ).click();
		await expect( modal ).toBeHidden();

		await mediaLibraryButton.click();
		await expect( modal ).toBeVisible();
		await expectCounts( 2, 2 );
	} );

	test( 'announces one new media frame per featured image modal open', async ( {
		editor,
		page,
	} ) => {
		await editor.openDocumentSettingsSidebar();
		const setFeaturedImage = page.getByRole( 'button', {
			name: 'Set featured image',
		} );
		await expect( setFeaturedImage ).toBeVisible();
		const expectCounts = await installMediaFrameCounter( page );

		await setFeaturedImage.click();
		const modal = page.locator( '.media-modal' );
		await expect( modal ).toBeVisible();
		await expect( modal.locator( '.media-frame-title' ) ).toHaveText(
			'Featured image'
		);
		await expectCounts( 1, 1 );

		await modal.locator( '.media-modal-close' ).click();
		await expect( modal ).toBeHidden();

		await setFeaturedImage.click();
		await expect( modal ).toBeVisible();
		await expectCounts( 2, 2 );
	} );
} );
