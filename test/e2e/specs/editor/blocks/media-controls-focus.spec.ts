import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// Adding or removing media switches these blocks between their placeholder
// and their content. The toolbar button and the sidebar Media control must
// survive that switch, or keyboard focus falls back to the page.
const BLOCKS = [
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
];

test.describe( 'Media controls focus', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	test.beforeEach( async ( { admin, page } ) => {
		await admin.createNewPost();

		// Answer uploads with a fake attachment, so no real media file is
		// needed and the test does not depend on the server's media support.
		let id = 1000;
		await page.route( '**/wp/v2/media**', async ( route ) => {
			if ( route.request().method() !== 'POST' ) {
				return route.continue();
			}
			const body =
				route.request().postDataBuffer()?.toString( 'latin1' ) ?? '';
			const mimeType = /Content-Type: (\S+)/.exec( body )?.[ 1 ] ?? '';
			const name = /filename="([^"]+)"/.exec( body )?.[ 1 ] ?? '';
			const url = `https://example.com/${ name }`;
			id++;
			await route.fulfill( {
				status: 201,
				contentType: 'application/json',
				body: JSON.stringify( {
					id,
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
				} ),
			} );
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-plugin-disable-client-side-media-processing'
		);
	} );

	for ( const { name, addLabel, file } of BLOCKS ) {
		const upload = {
			...file,
			buffer: Buffer.from( 'media' ),
		};

		test( `${ name } keeps focus on the toolbar button when media is added and reset`, async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( { name } );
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
			await editor.insertBlock( { name } );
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
} );
