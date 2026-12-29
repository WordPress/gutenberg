import type { Page } from '@playwright/test';
import {
	test,
	expect,
	type Editor,
} from '@wordpress/e2e-test-utils-playwright';

// Adding or removing media switches these blocks between their placeholder
// and their content. The toolbar button and the sidebar Media control must
// survive that switch, or keyboard focus falls back to the page.
type MediaBlock = {
	name: string;
	addLabel: string;
	file: { name: string; mimeType: string };
	// A block that only exists inside another, inserted into it.
	parent?: {
		name: string;
		innerBlocks: { name: string; attributes?: object }[];
	};
};

const BLOCKS: MediaBlock[] = [
	{
		name: 'core/file',
		addLabel: 'Add file',
		file: {
			name: 'e2e-test-document.pdf',
			mimeType: 'application/pdf',
		},
	},
	{
		name: 'core/video',
		addLabel: 'Add video',
		file: { name: 'e2e-test-video.mp4', mimeType: 'video/mp4' },
	},
	{
		name: 'core/media-text',
		addLabel: 'Add media',
		file: { name: 'e2e-test-image.png', mimeType: 'image/png' },
	},
	{
		name: 'core/audio',
		addLabel: 'Add audio',
		file: { name: 'e2e-test-audio.mp3', mimeType: 'audio/mpeg' },
	},
	{
		name: 'core/playlist-track',
		addLabel: 'Add audio',
		file: { name: 'e2e-test-track.mp3', mimeType: 'audio/mpeg' },
		// Beside a track with audio, as a playlist whose only track is reset
		// turns back into its own placeholder.
		parent: {
			name: 'core/playlist',
			innerBlocks: [
				{
					name: 'core/playlist-track',
					attributes: { src: 'https://example.com/e2e-existing.mp3' },
				},
			],
		},
	},
];

/**
 * Inserts the block without media and selects it.
 *
 * @param editor The editor fixture.
 * @param block  The block to insert.
 */
async function insertEmptyBlock( editor: Editor, block: MediaBlock ) {
	const { name, parent } = block;
	if ( ! parent ) {
		await editor.insertBlock( { name } );
		return;
	}
	await editor.insertBlock( {
		...parent,
		innerBlocks: [ ...parent.innerBlocks, { name } ],
	} );
	await editor.selectBlocks(
		editor.canvas.locator( `[data-type="${ name }"]` ).last()
	);
}

/**
 * Answers uploads with a fake attachment for the given file, so no real media
 * file is needed and the test does not depend on the server's media support.
 *
 * @param page          The Playwright page.
 * @param file          The file the test uploads.
 * @param file.name     Its name.
 * @param file.mimeType Its MIME type.
 */
async function mockUpload(
	page: Page,
	{ name, mimeType }: { name: string; mimeType: string }
) {
	const url = `https://example.com/${ name }`;
	await page.route( '**/wp/v2/media**', ( route ) =>
		route.request().method() === 'POST'
			? route.fulfill( {
					status: 201,
					json: {
						id: 1001,
						source_url: url,
						link: url,
						mime_type: mimeType,
						media_type: mimeType.startsWith( 'image/' )
							? 'image'
							: 'file',
						title: { raw: name, rendered: name },
						caption: { raw: '', rendered: '' },
						alt_text: '',
						media_details: {},
					},
				} )
			: route.continue()
	);
}

test.describe( 'Media controls focus', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	for ( const block of BLOCKS ) {
		const { name, addLabel, file } = block;
		const upload = {
			...file,
			buffer: Buffer.from( 'media' ),
		};

		test( `${ name } keeps focus on the toolbar button when media is added and reset`, async ( {
			editor,
			page,
		} ) => {
			await mockUpload( page, file );
			await insertEmptyBlock( editor, block );
			const toolbar = page.getByRole( 'toolbar', {
				name: 'Block tools',
			} );

			await toolbar.getByRole( 'button', { name: addLabel } ).click();
			await page
				.getByRole( 'menu' )
				.getByTestId( 'form-file-upload-input' )
				.setInputFiles( upload );
			const replaceButton = toolbar.getByRole( 'button', {
				name: 'Replace',
			} );
			await expect( replaceButton ).toBeFocused();

			await replaceButton.click();
			await page.getByRole( 'menuitem', { name: 'Reset' } ).click();
			await expect(
				toolbar.getByRole( 'button', { name: addLabel } )
			).toBeFocused();
		} );

		test( `${ name } keeps focus on the sidebar media control when media is added and reset`, async ( {
			editor,
			page,
		} ) => {
			await mockUpload( page, file );
			await insertEmptyBlock( editor, block );
			await editor.openDocumentSettingsSidebar();
			const mediaPanel = page.getByRole( 'region', {
				name: 'Editor settings',
			} );

			await mediaPanel.getByRole( 'button', { name: addLabel } ).click();
			await page
				.getByRole( 'menu' )
				.getByTestId( 'form-file-upload-input' )
				.setInputFiles( upload );
			const mediaButton = mediaPanel.getByRole( 'button', {
				name: file.name.replace( /\.\w+$/, '' ),
			} );
			await expect( mediaButton ).toBeFocused();

			await mediaPanel.getByRole( 'button', { name: 'Reset' } ).click();
			await expect(
				mediaPanel.getByRole( 'button', { name: addLabel } )
			).toBeFocused();
		} );
	}

	test( 'focuses the block after media is selected with the placeholder button', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const media = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_green.png'
		);
		await editor.insertBlock( { name: 'core/image' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Media Library' } )
			.press( 'Enter' );

		const dialog = page.getByRole( 'dialog', {
			name: 'Select or Upload Media',
		} );
		await dialog.getByRole( 'tab', { name: 'Media Library' } ).click();
		await dialog.getByRole( 'checkbox' ).first().click();
		await dialog
			.getByRole( 'button', { name: 'Select', exact: true } )
			.press( 'Enter' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Image' } )
		).toBeFocused();
		await requestUtils.deleteMedia( media.id );
	} );

	test( 'returns focus to the placeholder button when the media library is closed', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const button = editor.canvas.getByRole( 'button', {
			name: 'Media Library',
		} );
		await button.press( 'Enter' );
		await expect(
			page.getByRole( 'dialog', { name: 'Select or Upload Media' } )
		).toBeVisible();
		await page.keyboard.press( 'Escape' );

		await expect( button ).toBeFocused();
	} );
} );
