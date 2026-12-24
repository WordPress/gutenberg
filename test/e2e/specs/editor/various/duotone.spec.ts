import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE_URL = '/wp-includes/images/w-logo-blue.png';

test.describe( 'Duotone', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'keeps the block colors when set and cleared from the Filters panel', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/cover',
			attributes: {
				url: IMAGE_URL,
				style: { color: { text: '#ff0000' } },
			},
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'Cover' } },
			],
		} );
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Cover' } )
		);
		await editor.openDocumentSettingsSidebar();
		const editorSettings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		await editorSettings.getByRole( 'tab', { name: 'Styles' } ).click();

		await editorSettings.getByRole( 'button', { name: 'Duotone' } ).click();
		// The popover's controls, so other panels' buttons can't match.
		const duotonePopover = page.getByRole( 'group', {
			name: 'Duotone',
			exact: true,
		} );
		await duotonePopover
			.getByRole( 'option', { name: 'Duotone: Grayscale' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/cover',
				attributes: {
					style: {
						color: {
							text: '#ff0000',
							duotone: 'var:preset|duotone|grayscale',
						},
					},
				},
			},
		] );

		await duotonePopover
			.getByRole( 'button', { name: 'Clear', exact: true } )
			.click();

		// The exact style, so a leftover duotone value fails too.
		await expect
			.poll(
				async () => ( await editor.getBlocks() )[ 0 ].attributes.style
			)
			.toEqual( { color: { text: '#ff0000' } } );
	} );
} );
