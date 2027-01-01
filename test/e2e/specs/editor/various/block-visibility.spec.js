const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.use( {
	BlockVisibilityUtils: async ( { page }, use ) => {
		await use( new BlockVisibilityUtils( { page } ) );
	},
} );

test.describe( 'Block Visibility', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterEach( async ( { page } ) => {
		// Show all blocks and variations again.
		await page.evaluate( () => {
			window.wp.data
				.dispatch( 'core/preferences' )
				.set( 'core', 'hiddenBlockTypes', [] );
		} );
	} );

	test( 'should hide/show the block', async ( {
		page,
		BlockVisibilityUtils,
	} ) => {
		// Hide heading block.
		await BlockVisibilityUtils.openBlockVisibilityManager();
		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'Heading' } )
			.uncheck();
		await page
			.getByRole( 'dialog', {
				name: 'Preferences',
			} )
			.getByRole( 'button', { name: 'Close' } )
			.click();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', {
				name: 'Search',
			} )
			.fill( 'Heading' );

		await expect(
			page
				.getByRole( 'tabpanel', { name: 'Blocks' } )
				.getByRole( 'option', { name: 'Heading' } ),
			'Heading block should not be visible'
		).toBeHidden();

		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		// Show heading block again.
		await BlockVisibilityUtils.openBlockVisibilityManager();

		await expect(
			page
				.getByRole( 'region', { name: 'Available block types' } )
				.getByRole( 'checkbox', { name: 'Heading' } ),
			'Heading block should be unchecked'
		).not.toBeChecked();

		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'Heading' } )
			.check();
		await page
			.getByRole( 'dialog', {
				name: 'Preferences',
			} )
			.getByRole( 'button', { name: 'Close' } )
			.click();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();
		await page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'searchbox', {
				name: 'Search',
			} )
			.fill( 'Heading' );

		await expect(
			page
				.getByRole( 'tabpanel', { name: 'Blocks' } )
				.getByRole( 'option', { name: 'Heading', exact: true } ),
			'Heading block should be visible'
		).toBeVisible();
	} );

	test( 'should hide/show all blocks in a category at once', async ( {
		page,
		BlockVisibilityUtils,
	} ) => {
		// Hide Media category blocks.
		await BlockVisibilityUtils.openBlockVisibilityManager();
		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'Media', exact: true } )
			.uncheck();
		await page
			.getByRole( 'dialog', {
				name: 'Preferences',
			} )
			.getByRole( 'button', { name: 'Close' } )
			.click();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		await expect(
			page
				.getByRole( 'tabpanel', { name: 'Blocks' } )
				.getByRole( 'heading', { name: 'Media' } ),
			'Media category should not be visible'
		).toBeHidden();

		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		// Show Media category blocks again.
		await BlockVisibilityUtils.openBlockVisibilityManager();

		await expect(
			page
				.getByRole( 'region', { name: 'Available block types' } )
				.getByRole( 'checkbox', { name: 'Media', exact: true } ),
			'Media category should be unchecked'
		).not.toBeChecked();

		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'Media', exact: true } )
			.check();
		await page
			.getByRole( 'dialog', {
				name: 'Preferences',
			} )
			.getByRole( 'button', { name: 'Close' } )
			.click();
		await page
			.getByRole( 'button', { name: 'Block Inserter', exact: true } )
			.click();

		await expect(
			page
				.getByRole( 'tabpanel', { name: 'Blocks' } )
				.getByRole( 'heading', { name: 'Media' } ),
			'Media category should be visible'
		).toBeVisible();
	} );

	test( 'should search for blocks by keyword', async ( {
		page,
		BlockVisibilityUtils,
	} ) => {
		await BlockVisibilityUtils.openBlockVisibilityManager();
		await page
			.getByRole( 'searchbox', {
				name: 'Search for a block',
			} )
			.fill( 'poetry' );
		const blockCategories = page
			.getByRole( 'region', {
				name: 'Available block types',
			} )
			.getByRole( 'group' );

		await expect(
			blockCategories,
			'Only one category should be visible'
		).toHaveCount( 1 );

		await expect(
			blockCategories.first().getByRole( 'checkbox', { name: 'Text' } ),
			'Text category should be visible'
		).toBeVisible();

		const textCategoryBlocksList = blockCategories
			.first()
			.getByRole( 'list' );

		await expect(
			textCategoryBlocksList.getByRole( 'checkbox' ),
			'Only one block should be visible'
		).toHaveCount( 1 );

		await expect(
			textCategoryBlocksList.getByRole( 'checkbox', { name: 'Poetry' } ),
			'Poetry block should be visible'
		).toBeVisible();
	} );

	test( 'should hide/show a block variation', async ( {
		editor,
		page,
		pageUtils,
		BlockVisibilityUtils,
	} ) => {
		const manager = page.getByRole( 'region', {
			name: 'Available block types',
		} );
		const searchbox = page.getByRole( 'searchbox', {
			name: 'Search for a block',
		} );
		const closeButton = page
			.getByRole( 'dialog', { name: 'Preferences' } )
			.getByRole( 'button', { name: 'Close' } );

		await BlockVisibilityUtils.openBlockVisibilityManager();
		await manager
			.getByRole( 'button', { name: 'Group variations' } )
			.click();
		await manager.getByRole( 'checkbox', { name: 'Row' } ).uncheck();
		await expect( page.getByText( '1 block is hidden.' ) ).toBeVisible();

		// Variations can be found by name.
		await searchbox.fill( 'youtube' );
		await manager.getByRole( 'checkbox', { name: 'YouTube' } ).uncheck();
		await expect( page.getByText( '2 blocks are hidden.' ) ).toBeVisible();
		await closeButton.click();

		// All block types are still allowed.
		expect(
			await page.evaluate(
				() =>
					window.wp.data.select( 'core/block-editor' ).getSettings()
						.allowedBlockTypes
			)
		).toBe( true );

		const inserterButton = page.getByRole( 'button', {
			name: 'Block Inserter',
			exact: true,
		} );
		const library = page.getByRole( 'region', { name: 'Block Library' } );
		const row = library.getByRole( 'option', { name: 'Row', exact: true } );
		const youtube = library.getByRole( 'option', { name: 'YouTube' } );
		await inserterButton.click();
		await expect(
			library.getByRole( 'option', { name: 'Stack', exact: true } )
		).toBeVisible();
		await expect( row ).toBeHidden();
		await expect(
			library.getByRole( 'option', { name: 'Vimeo' } )
		).toBeVisible();
		await expect( youtube ).toBeHidden();
		await inserterButton.click();

		// Pasting a link still creates the embed.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		pageUtils.setClipboardData( {
			plainText: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
		} );
		await pageUtils.pressKeys( 'primary+v' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/embed',
				attributes: { providerNameSlug: 'youtube' },
			},
		] );

		// Reset shows the variations again.
		await BlockVisibilityUtils.openBlockVisibilityManager();
		await page.getByRole( 'button', { name: 'Reset' } ).click();
		await closeButton.click();
		await inserterButton.click();
		await expect( row ).toBeVisible();
		await expect( youtube ).toBeVisible();
	} );

	test( 'should reset hidden blocks', async ( {
		page,
		BlockVisibilityUtils,
	} ) => {
		await BlockVisibilityUtils.openBlockVisibilityManager();

		// Hide Heading and List blocks.
		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'Heading' } )
			.uncheck();
		await page
			.getByRole( 'region', { name: 'Available block types' } )
			.getByRole( 'checkbox', { name: 'List', exact: true } )
			.uncheck();

		// Reset hidden blocks.
		await page.getByRole( 'button', { name: 'Reset' } ).click();

		await expect(
			page
				.getByRole( 'region', { name: 'Available block types' } )
				.getByRole( 'checkbox', { name: 'Heading' } ),
			'Heading block should be checked'
		).toBeChecked();
		await expect(
			page
				.getByRole( 'region', { name: 'Available block types' } )
				.getByRole( 'checkbox', { name: 'List', exact: true } ),
			'List block should be checked'
		).toBeChecked();
	} );
} );

class BlockVisibilityUtils {
	constructor( { page, admin, requestUtils } ) {
		this.page = page;
		this.admin = admin;
		this.requestUtils = requestUtils;
	}
	async openBlockVisibilityManager() {
		await this.page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Options' } )
			.click();
		await this.page
			.getByRole( 'menuitem', { name: 'Preferences' } )
			.click();
		await this.page.getByRole( 'tab', { name: 'Blocks' } ).click();
	}
}
