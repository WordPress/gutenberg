const {
	test,
	expect,
	Editor,
} = require( '@wordpress/e2e-test-utils-playwright' );

const BASE_URL = process.env.WP_BASE_URL || 'http://localhost:8889';

const ENDPOINT = [
	'/wp/v2/block-renderer',
	`rest_route=${ encodeURIComponent( '/wp/v2/block-renderer' ) }`,
];

function defer() {
	let resolve;
	const deferred = new Promise( ( res ) => {
		resolve = res;
	} );
	deferred.resolve = resolve;
	return deferred;
}

test.describe( 'Server-side rendered block', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
	} );

	test.beforeEach( async ( { admin, editor } ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'test/server-side-rendered-block' } );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
	} );

	test( 'displays updated content after changing the block attributes', async ( {
		editor,
		page,
	} ) => {
		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Test Server-Side Render',
		} );

		await page.getByRole( 'spinbutton', { name: 'Count' } ).fill( '1' );
		await expect( block ).toHaveText( 'Coffee count: 1' );
	} );

	test( 'displays an error message when the server-side render request fails', async ( {
		editor,
		context,
		page,
	} ) => {
		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Test Server-Side Render',
		} );

		await expect( block ).toHaveText( 'Coffee count: 0' );

		await context.setOffline( true );
		await page.getByRole( 'spinbutton', { name: 'Count' } ).fill( '5' );

		await expect( block ).toContainText( 'Error loading block' );
	} );

	test( 'displays a special placeholder when the request returns an empty successful response', async ( {
		editor,
		page,
	} ) => {
		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Test Server-Side Render',
		} );

		await expect( block ).toHaveText( 'Coffee count: 0' );

		// Input more than maximum value to trigger empty response.
		await page.getByRole( 'spinbutton', { name: 'Count' } ).fill( '20' );
		await expect( block ).toHaveText( 'Block rendered as empty.' );
	} );

	test( 'displays previous content followed by a loading spinner after a slight delay', async ( {
		editor,
		page,
	} ) => {
		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Test Server-Side Render',
		} );
		const deferred = defer();

		await expect( block ).toHaveText( 'Coffee count: 0' );
		await page.route(
			( url ) => ENDPOINT.some( ( u ) => url.href.includes( u ) ),
			async ( route ) => {
				await deferred;
				await route.continue();
			}
		);

		await page.getByRole( 'spinbutton', { name: 'Count' } ).fill( '3' );

		await expect( block.locator( '.components-spinner' ) ).toBeVisible();
		await expect( block ).toHaveText( 'Coffee count: 0' );
		await deferred.resolve();
		await expect( block ).toHaveText( 'Coffee count: 3' );
	} );
} );

test.describe( 'PHP-only auto-register blocks', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
	} );

	test( 'should register blocks with autoRegister flag', async ( {
		editor,
	} ) => {
		// Block with autoRegister flag should be insertable
		await editor.insertBlock( { name: 'test/auto-register-block' } );

		const block = editor.canvas.getByText( 'Auto-register block content' );
		await expect( block ).toBeVisible();

		// Verify the auto-registered block uses API version 3
		// (minimum version set if not specified or registered with version < 3)
		const blockType = await editor.page.evaluate( () => {
			return window.wp.blocks.getBlockType( 'test/auto-register-block' );
		} );
		expect( blockType.apiVersion ).toBe( 3 );

		// Block without autoRegister flag should NOT exist in registry
		const blockExists = await editor.page.evaluate( () => {
			return (
				window.wp.blocks.getBlockType(
					'test/php-only-no-auto-register'
				) !== undefined
			);
		} );
		expect( blockExists ).toBe( false );
	} );

	test( 'should use PHP-defined metadata (title, icon, category, keywords) for auto-registered blocks', async ( {
		page,
	} ) => {
		// Open the inserter
		await page.getByRole( 'button', { name: 'Block Inserter' } ).click();

		// Search using the custom title defined in PHP
		await page
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'Auto Register Test Block' );

		// Verify the block appears with the custom title
		const blockOption = page.getByRole( 'option', {
			name: 'Auto Register Test Block',
		} );
		await expect( blockOption ).toBeVisible();

		// Verify block metadata is correctly set from PHP
		const blockType = await page.evaluate( () => {
			return window.wp.blocks.getBlockType( 'test/auto-register-block' );
		} );

		// These should match the PHP-defined values
		// Icon is normalized to object format by WordPress
		expect( blockType.title ).toBe( 'Auto Register Test Block' );
		expect( blockType.icon.src ).toBe( 'admin-generic' );
		expect( blockType.category ).toBe( 'widgets' );
		expect( blockType.description ).toBe(
			'A test block for auto-registration'
		);
		expect( blockType.keywords ).toContain( 'serverblock' );
		expect( blockType.keywords ).toContain( 'autotest' );
	} );

	test( 'should render server-side content for auto-registered blocks with block supports', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'test/auto-register-block',
		} );

		const block = editor.canvas.getByText( 'Auto-register block content' );
		await expect( block ).toBeVisible();

		// Verify default background value is shown
		const backgroundText = editor.canvas.getByText( 'Background: default' );
		await expect( backgroundText ).toBeVisible();

		// Verify block has proper wrapper classes
		const blockWrapper = editor.canvas.locator( '.auto-register-example' );
		await expect( blockWrapper ).toBeVisible();

		// Verify the block wrapper has the wp-block class applied
		const wpBlockClass = editor.canvas
			.locator( '.wp-block-test-auto-register-block' )
			.first();
		await expect( wpBlockClass ).toBeVisible();

		// Change the background color and get its name
		await blockWrapper.click();
		await editor.openDocumentSettingsSidebar();

		// Background color now lives in the Background panel and is hidden by
		// default for this block, so reveal it via the panel options menu.
		await page
			.getByRole( 'button', { name: 'Background options' } )
			.click();
		await page
			.getByRole( 'menuitemcheckbox', { name: 'Color, show' } )
			.click();

		const backgroundColorButton = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.locator( '.components-tools-panel' )
			.filter( {
				has: page.getByRole( 'heading', { name: 'Background' } ),
			} )
			.getByRole( 'button', { name: 'Color', exact: true } );
		await backgroundColorButton.click();

		const firstColor = page.getByRole( 'option' ).first();
		const colorName = await firstColor.getAttribute( 'aria-label' );
		await firstColor.click();

		// Verify background is no longer 'default'
		await expect( backgroundText ).toBeHidden();

		// Verify the selected color appears in the block content
		const colorText = editor.canvas.getByText(
			`Background: ${ colorName.toLowerCase().replace( /\s+/g, '-' ) }`
		);
		await expect( colorText ).toBeVisible();
	} );

	test( 'should generate inspector controls from block attributes', async ( {
		editor,
		page,
	} ) => {
		// Insert the block with auto-generated controls
		await editor.insertBlock( {
			name: 'test/auto-register-with-controls',
		} );

		// Open the document settings sidebar
		await editor.openDocumentSettingsSidebar();

		// Verify auto-generated controls are present
		// String attribute → text input
		const titleInput = page.getByRole( 'textbox', { name: 'Title' } );
		await expect( titleInput ).toBeVisible();
		await expect( titleInput ).toHaveValue( 'My Emoji Collection' );

		// Integer attribute → number input
		const countInput = page.getByRole( 'spinbutton', { name: 'Count' } );
		await expect( countInput ).toBeVisible();
		await expect( countInput ).toHaveValue( '5' );

		// Number attribute → number control
		const spacingInput = page.getByRole( 'spinbutton', {
			name: 'Spacing',
		} );
		await expect( spacingInput ).toBeVisible();
		await expect( spacingInput ).toHaveValue( '0.1' );

		// Boolean attribute → toggle/checkbox
		const showEmojisInput = page.getByRole( 'checkbox', {
			name: 'Show Emojis',
		} );
		await expect( showEmojisInput ).toBeVisible();
		await expect( showEmojisInput ).toBeChecked();

		// Enum attribute → select control
		const emojiInput = page.getByRole( 'combobox', {
			name: 'Emoji',
			exact: true,
		} );
		await expect( emojiInput ).toBeVisible();
		await expect( emojiInput ).toHaveValue( '⭐' );

		// Enum attribute → select control
		await expect(
			page.getByLabel( 'Emoji', { exact: true } )
		).toBeVisible();
	} );

	test( 'should reset block attributes to their default values', async ( {
		editor,
		page,
	} ) => {
		// Insert the block with auto-generated controls
		await editor.insertBlock( {
			name: 'test/auto-register-with-controls',
		} );

		// Open the document settings sidebar
		await editor.openDocumentSettingsSidebar();

		// Verify auto-generated controls are present
		// String attribute → text input
		const titleInput = page.getByRole( 'textbox', { name: 'Title' } );
		await titleInput.fill( 'My New Emoji Collection' );

		// Integer attribute → number input
		const countInput = page.getByRole( 'spinbutton', { name: 'Count' } );
		await countInput.fill( '10' );

		// Number attribute → number control
		const spacingInput = page.getByRole( 'spinbutton', {
			name: 'Spacing',
		} );
		await spacingInput.fill( '0.2' );

		// Boolean attribute → toggle/checkbox
		const showEmojisInput = page.getByRole( 'checkbox', {
			name: 'Show Emojis',
		} );
		await showEmojisInput.uncheck();

		// Enum attribute → select control
		const emojiInput = page.getByRole( 'combobox', {
			name: 'Emoji',
			exact: true,
		} );
		await emojiInput.selectOption( '❤️' );

		// Click the Reset All button
		await page.getByRole( 'button', { name: 'Settings options' } ).click();
		await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();

		// Verify the block attributes are reset to their default values
		await expect( titleInput ).toHaveValue( 'My Emoji Collection' );
		await expect( countInput ).toHaveValue( '5' );
		await expect( spacingInput ).toHaveValue( '0.1' );
		await expect( showEmojisInput ).toBeChecked();
		await expect( emojiInput ).toHaveValue( '⭐' );
	} );

	test.describe( 'with block bindings', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activatePlugin(
				'gutenberg-test-block-bindings'
			);
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deactivatePlugin(
				'gutenberg-test-block-bindings'
			);
		} );

		test( 'generated inspector controls should reflect bound attribute values', async ( {
			editor,
			page,
		} ) => {
			// Insert the block with bindings on multiple attributes.
			await editor.insertBlock( {
				name: 'test/auto-register-with-controls',
				attributes: {
					metadata: {
						bindings: {
							title: {
								source: 'core/post-meta',
								args: { key: 'text_custom_field' },
							},
							count: {
								source: 'core/post-meta',
								args: { key: 'integer' },
							},
							spacing: {
								source: 'core/post-meta',
								args: { key: 'number_custom_field' },
							},
							showEmojis: {
								source: 'core/post-meta',
								args: { key: 'boolean' },
							},
						},
					},
				},
			} );

			await editor.openDocumentSettingsSidebar();

			// Controls should show bound values from the source,
			// not the block attribute defaults.
			await expect( page.getByLabel( 'Title' ) ).toHaveValue(
				'Value of the text custom field'
			);
			await expect( page.getByLabel( 'Count' ) ).toHaveValue( '3' );
			await expect( page.getByLabel( 'Spacing' ) ).toHaveValue( '0.5' );
			await expect( page.getByLabel( 'Show Emojis' ) ).toBeChecked();

			// Change an unbound attribute, so that Reset all has something to reset.
			const emojiInput = page.getByRole( 'combobox', {
				name: 'Emoji',
				exact: true,
			} );
			await emojiInput.selectOption( '❤️' );

			await page
				.getByRole( 'button', { name: 'Settings options' } )
				.click();
			await page.getByRole( 'menuitem', { name: 'Reset all' } ).click();

			// Reset all resets unbound attributes and leaves bound ones alone.
			await expect( emojiInput ).toHaveValue( '⭐' );
			await expect( page.getByLabel( 'Title' ) ).toHaveValue(
				'Value of the text custom field'
			);
			await expect
				.poll( () =>
					page.evaluate(
						() =>
							window.wp.data
								.select( 'core/editor' )
								.getEditedPostAttribute( 'meta' )
								?.text_custom_field
					)
				)
				.toBe( 'Value of the text custom field' );
		} );
	} );
} );

test.describe( 'Server-side render post_id permission handling', () => {
	const AUTHOR = {
		username: 'ssrpermissionauthor',
		password: 'ssrpermissionauthorpassword',
	};
	let adminPostId;

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
		// Clean up leftovers from interrupted runs, so that the
		// `createUser` call below can't collide with an existing user.
		await requestUtils.deleteAllUsers();
		await requestUtils.createUser( {
			username: AUTHOR.username,
			email: 'ssrpermissionauthor@example.com',
			roles: [ 'author' ],
			password: AUTHOR.password,
		} );
		const post = await requestUtils.createPost( {
			title: 'Admin owned post',
			status: 'publish',
		} );
		adminPostId = post.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin(
			'gutenberg-test-server-side-rendered-block'
		);
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllUsers();
	} );

	// The block-renderer endpoint requires `edit_post` permissions for the
	// post referenced by `post_id`, so server-side rendered previews used to
	// fail when the `postId` block context referenced a post the current
	// user can't edit. See https://github.com/WordPress/gutenberg/issues/79949.
	test( 'renders without post context instead of erroring when the user cannot edit the post', async ( {
		browser,
	} ) => {
		// Log in as an author: the bug only reproduces for users who can't
		// edit the post referenced by the `postId` context.
		const context = await browser.newContext( { baseURL: BASE_URL } );
		try {
			const page = await context.newPage();
			await page.goto( '/wp-login.php' );
			await page.locator( '#user_login' ).fill( AUTHOR.username );
			await page.locator( '#user_pass' ).fill( AUTHOR.password );
			await page.getByRole( 'button', { name: 'Log In' } ).click();
			await page.waitForURL( '**/wp-admin/**' );

			await page.goto( '/wp-admin/post-new.php' );
			await page.waitForFunction(
				() => window?.wp?.data && window?.wp?.blocks
			);
			await page.evaluate( () => {
				window.wp.data
					.dispatch( 'core/preferences' )
					.set( 'core/edit-post', 'welcomeGuide', false );
			} );

			const editor = new Editor( { page } );

			// Wait until the editor is initialized before inserting blocks,
			// so they aren't wiped out by the initial content reset.
			await editor.canvas
				.getByRole( 'textbox', { name: 'Add title' } )
				.waitFor( { timeout: 15000 } );

			await editor.insertBlock( {
				name: 'test/post-context-provider',
				attributes: { postId: adminPostId, postType: 'post' },
				innerBlocks: [
					{ name: 'test/auto-register-block' },
					{ name: 'core/breadcrumbs' },
				],
			} );

			// The auto-registered PHP-only block renders without post context
			// instead of showing "Error loading block: Sorry, you are not
			// allowed to read blocks of this post."
			await expect(
				editor.canvas.getByText( 'Auto-register block content' )
			).toBeVisible();

			// The Breadcrumbs block falls back to its placeholder instead of
			// loading indefinitely or showing an error.
			await expect(
				editor.canvas
					.locator( '[data-type="core/breadcrumbs"]' )
					.locator( 'ol' )
			).toBeVisible();

			await expect(
				editor.canvas.getByText( /Error loading block/ )
			).toHaveCount( 0 );
		} finally {
			// Close the context even when an assertion throws, so a failure
			// can't leak the extra browser context into other tests.
			await context.close();
		}
	} );

	// The `postId` and `postType` contexts can be provided by different
	// blocks, so the pair may not designate an existing post — e.g. a block
	// providing only `postId` while `postType` comes from the editor root. A
	// permission check against the wrong post type can't tell whether the
	// user can edit the referenced post, so `post_id` must keep being sent
	// and the server decides, as it did before the permission check existed.
	test( 'keeps sending post_id when the postId context does not match the postType context', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();

		const renderedWithPostId = page.waitForRequest(
			( request ) =>
				ENDPOINT.some( ( u ) => request.url().includes( u ) ) &&
				request.url().includes( `post_id=${ adminPostId }` )
		);

		// `postId` references a post, while `postType` claims it is a page.
		await editor.insertBlock( {
			name: 'test/post-context-provider',
			attributes: { postId: adminPostId, postType: 'page' },
			innerBlocks: [ { name: 'test/auto-register-block' } ],
		} );

		// The block-renderer request still carries the `post_id`...
		await renderedWithPostId;

		// ...and the block renders with it (an admin can edit the post).
		await expect(
			editor.canvas.getByText( 'Auto-register block content' )
		).toBeVisible();
		await expect(
			editor.canvas.getByText( /Error loading block/ )
		).toHaveCount( 0 );
	} );
} );
