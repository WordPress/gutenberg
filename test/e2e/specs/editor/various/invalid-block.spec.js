const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Invalid blocks', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should show an invalid block message with clickable options', async ( {
		editor,
		page,
	} ) => {
		// Create an empty paragraph with the focus in the block.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'hello' );

		// Change to HTML mode and close the options.
		await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );

		// Focus on the textarea and enter an invalid paragraph.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.getByRole( 'textbox' )
			.fill( '<p>invalid paragraph' );

		// Takes the focus away from the block so the invalid warning is triggered.
		await editor.saveDraft();

		// Click on the 'three-dots' menu toggle.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.getByRole( 'button', { name: 'More options' } )
			.click();

		await page
			.getByRole( 'menu', { name: 'More options' } )
			.getByRole( 'menuitem', { name: 'Resolve' } )
			.click();

		// Check we get the resolve modal with the appropriate contents.
		await expect(
			page
				.getByRole( 'dialog', { name: 'Resolve Block' } )
				.locator( '.block-editor-block-compare__html' )
		).toHaveText( [ '<p>invalid paragraph', '<p>invalid paragraph</p>' ] );
	} );

	test( 'should recover a block when the template is locked', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.setContent( `<!-- wp:group {"templateLock":"all"} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading" data-test="test">Hello</h2>
<!-- /wp:heading --></div>
<!-- /wp:group -->` );

		const recoverButton = editor.canvas.getByRole( 'button', {
			name: 'Attempt recovery',
		} );
		await recoverButton.click();

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Heading' } )
		).toBeFocused();
		await page.keyboard.type( 'Oh ' );
		await expect.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:group {"templateLock":"all"} -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">Oh Hello</h2>
<!-- /wp:heading --></div>
<!-- /wp:group -->` );

		// Undo the typing, then the recovery.
		await pageUtils.pressKeys( 'primary+z', { times: 2 } );
		await expect( recoverButton ).toBeVisible();
	} );

	test( 'should keep the edits of a recovered block when it becomes invalid again', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent( `<!-- wp:heading -->
<h2 class="wp-block-heading" data-test="test">Hello</h2>
<!-- /wp:heading -->` );
		await editor.canvas
			.getByRole( 'button', { name: 'Attempt recovery' } )
			.click();

		const heading = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect( heading ).toBeFocused();
		await page.keyboard.type( 'Oh ' );

		// Leave the tag unclosed.
		await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );
		await heading
			.getByRole( 'textbox' )
			.fill( '<h2 class="wp-block-heading">Oh Hello' );
		// Takes the focus away from the block so the invalid warning is triggered.
		await editor.saveDraft();

		await expect(
			heading.getByRole( 'button', { name: 'Attempt recovery' } )
		).toBeVisible();
		expect( await editor.getEditedPostContent() ).toBe( `<!-- wp:heading -->
<h2 class="wp-block-heading">Oh Hello
<!-- /wp:heading -->` );
	} );

	test( 'should show a block visually when it is recovered while editing its HTML', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'hello' },
		} );
		await editor.clickBlockOptionsMenuItem( 'Edit as HTML' );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.getByRole( 'textbox' ).fill( '<p>invalid paragraph' );
		// Takes the focus away from the block so the invalid warning is triggered.
		await editor.saveDraft();
		await paragraph
			.getByRole( 'button', { name: 'Attempt recovery' } )
			.click();

		await expect( paragraph ).toBeFocused();
		await expect( paragraph ).toHaveText( 'invalid paragraph' );
	} );

	test( 'should strip potentially malicious on* attributes', async ( {
		editor,
		page,
	} ) => {
		let hasAlert = false;
		let error = '';
		let warning = '';

		page.on( 'dialog', () => {
			hasAlert = true;
		} );

		page.on( 'console', ( msg ) => {
			if ( msg.type() === 'error' ) {
				error = msg.text();
			}

			if ( msg.type() === 'warning' ) {
				warning = msg.text();
			}
		} );

		await editor.setContent( `
			<!-- wp:paragraph -->
			<p>aaaa <img src onerror=alert(1)></x dde></x>1
			<!-- /wp:paragraph -->
		` );

		// Give the browser time to show the alert.
		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.getByRole( 'button', { name: 'Attempt recovery' } )
		).toBeVisible();

		expect( hasAlert ).toBe( false );
		expect( error ).toContain(
			'Block validation: Block validation failed'
		);
		expect( warning ).toContain(
			'Block validation: Malformed HTML detected'
		);
	} );

	test( 'should not trigger malicious script tags when using a shortcode block', async ( {
		editor,
		page,
	} ) => {
		let hasAlert = false;

		page.on( 'dialog', () => {
			hasAlert = true;
		} );

		await editor.setContent( `
			<!-- wp:shortcode -->
			<animate onbegin=alert(1) attributeName=x dur=1s><script>alert("EVIL");</script><style>@keyframes x{}</style><a style="animation-name:x" onanimationstart="alert(2)"></a>
			<!-- /wp:shortcode -->
		` );

		// Give the browser time to show the alert.
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Shortcode' } )
		).toBeVisible();

		expect( hasAlert ).toBe( false );
	} );
} );
