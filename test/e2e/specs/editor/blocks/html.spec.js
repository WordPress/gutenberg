const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'HTML block', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'can be created by typing "/html"', async ( { editor, page } ) => {
		// Create a Custom HTML block with the slash shortcut.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '/html' );
		await expect(
			page.locator( 'role=option[name="Custom HTML"i][selected]' )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit HTML' } )
			.click();
		await page.getByRole( 'dialog' ).getByRole( 'textbox' ).click();
		await page.keyboard.type( '<p>Pythagorean theorem: ' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type(
			'<var>a</var><sup>2</sup> + <var>b</var><sup>2</sup> = <var>c</var><sup>2</sup> </p>'
		);
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Update' } )
			.click();
		// Check the content.
		const content = await editor.getEditedPostContent();
		expect( content ).toBe(
			`<!-- wp:html -->
<p>Pythagorean theorem: 
<var>a</var><sup>2</sup> + <var>b</var><sup>2</sup> = <var>c</var><sup>2</sup> </p>
<!-- /wp:html -->`
		);
	} );

	test( 'should not encode <', async ( { editor, page } ) => {
		// Create a Custom HTML block with the slash shortcut.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '/html' );
		await expect(
			page.locator( 'role=option[name="Custom HTML"i][selected]' )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit HTML' } )
			.click();
		await page.getByRole( 'dialog' ).getByRole( 'textbox' ).click();
		await page.keyboard.type( '1 < 2' );
		await page
			.getByRole( 'dialog' )
			.getByRole( 'button', { name: 'Update' } )
			.click();
		await editor.publishPost();
		await page.reload();
		await expect(
			editor.canvas.locator( '[data-type="core/html"]' )
		).toContainText( '1 < 2' );
	} );

	test( 'shows no permission warning to a user who can use unfiltered HTML', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/html' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit HTML' } )
			.click();

		const dialog = page.getByRole( 'dialog' );
		await expect(
			dialog.getByRole( 'tab', { name: 'CSS' } )
		).toBeVisible();
		await expect( dialog ).not.toContainText(
			'permission to use unfiltered HTML'
		);
	} );

	test( 'shows a selectable marker when the markup renders nothing', async ( {
		editor,
	} ) => {
		// The canvas strips scripts, so a script-only block renders nothing.
		await editor.setContent( `<!-- wp:paragraph -->
<p>Before</p>
<!-- /wp:paragraph -->

<!-- wp:html -->
<script>window.__customHtmlBlock = true;</script>
<!-- /wp:html -->

<!-- wp:paragraph -->
<p>After</p>
<!-- /wp:paragraph -->` );

		const block = editor.canvas.locator( '[data-type="core/html"]' );
		const marker = block.locator( '.block-library-html__no-output-marker' );

		// The block takes no space, as on the front end, and a marker floats
		// over its position instead.
		await expect( marker ).toBeVisible();
		expect(
			await block.evaluate(
				( element ) => element.getBoundingClientRect().height
			)
		).toBe( 0 );

		await marker.click();
		await expect( block ).toHaveClass( /is-selected/ );
		await expect( block ).toBeFocused();
	} );

	test( 'keeps the markers of consecutive blocks apart', async ( {
		editor,
	} ) => {
		await editor.setContent( `<!-- wp:paragraph -->
<p>Before</p>
<!-- /wp:paragraph -->

<!-- wp:html -->
<script>window.__first = true;</script>
<!-- /wp:html -->

<!-- wp:html -->
<style>.second { color: red; }</style>
<!-- /wp:html -->

<!-- wp:paragraph -->
<p>After</p>
<!-- /wp:paragraph -->` );

		// Both blocks sit at the same position, so their markers must not
		// cover each other: a click on each one selects its own block.
		const blocks = editor.canvas.locator( '[data-type="core/html"]' );
		for ( const index of [ 0, 1 ] ) {
			const block = blocks.nth( index );
			await block
				.locator( '.block-library-html__no-output-marker' )
				.click();
			await expect( block ).toHaveClass( /is-selected/ );
		}
	} );

	test( 'shows no marker when the markup renders content', async ( {
		editor,
	} ) => {
		await editor.setContent( `<!-- wp:html -->
<p>Hello</p>
<!-- /wp:html -->` );

		const block = editor.canvas.locator( '[data-type="core/html"]' );
		await expect( block ).toContainText( 'Hello' );
		await expect(
			block.locator( '.block-library-html__no-output-marker' )
		).toHaveCount( 0 );
	} );

	test( 'supports editable inner blocks within static HTML', async ( {
		editor,
		page,
	} ) => {
		await editor.setContent(
			`<!-- wp:html -->
<div class="banner"><h1>Static heading</h1><!-- wp:paragraph -->
<p>Editable paragraph</p>
<!-- /wp:paragraph --><footer>Static footer</footer></div>
<!-- /wp:html -->`
		);

		// The inner paragraph renders at its position within the static
		// markup and is editable in place.
		const paragraph = editor.canvas.locator(
			'role=document[name="Block: Paragraph"i]'
		);
		await expect( paragraph ).toBeVisible();
		await paragraph.click();
		await expect( paragraph ).toBeFocused();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' updated' );

		expect( await editor.getEditedPostContent() ).toBe(
			`<!-- wp:html -->
<div class="banner"><h1>Static heading</h1><!-- wp:paragraph -->
<p>Editable paragraph updated</p>
<!-- /wp:paragraph --><footer>Static footer</footer></div>
<!-- /wp:html -->`
		);

		// The inner block is locked: the options menu offers no removal and
		// the toolbar offers no movers.
		await editor.clickBlockToolbarButton( 'Options' );
		const optionsMenu = page.getByRole( 'menu', { name: 'Options' } );
		await expect( optionsMenu ).toBeVisible();
		await expect(
			optionsMenu.getByRole( 'menuitem', { name: 'Delete' } )
		).toBeHidden();
		await page.keyboard.press( 'Escape' );
		await expect(
			page.locator(
				'role=toolbar[name="Block tools"i] >> role=button[name="Move up"i]'
			)
		).toBeHidden();
	} );
} );

test.describe( 'HTML block for a user who cannot use unfiltered HTML', () => {
	const USERNAME = 'html-block-author';
	const PASSWORD = 'password';
	const NOTICE =
		'Some elements shown in the preview, such as iframes, may be removed when you save.';

	test.use( { storageState: { cookies: [], origins: [] } } );

	test.beforeEach( async ( { requestUtils } ) => {
		await requestUtils.createUser( {
			username: USERNAME,
			email: `${ USERNAME }@example.com`,
			password: PASSWORD,
			roles: [ 'author' ],
		} );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllUsers();
	} );

	test( 'warns that elements in the preview may be removed on save', async ( {
		admin,
		editor,
		page,
	} ) => {
		await page.goto( '/wp-login.php' );
		await page.getByLabel( 'Username or Email Address' ).fill( USERNAME );
		await page
			.getByRole( 'textbox', { name: 'Password' } )
			.fill( PASSWORD );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await page.waitForURL( /wp-admin/ );

		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/html' } );
		await editor.canvas
			.getByRole( 'button', { name: 'Edit HTML' } )
			.click();

		await expect( page.getByRole( 'dialog' ) ).toContainText( NOTICE );
	} );
} );
