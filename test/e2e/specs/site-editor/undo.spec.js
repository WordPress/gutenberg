const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'undo', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'does not empty header', async ( { admin, page, editor } ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		// Check if there's a valid child block with a type (not appender).
		await expect(
			editor.canvas.locator(
				'[data-type="core/template-part"] [data-type]'
			)
		).not.toHaveCount( 0 );

		// insert a block
		await editor.insertBlock( { name: 'core/paragraph' } );

		// undo
		await page
			.getByRole( 'button', {
				name: 'Undo',
			} )
			.click();

		// Check if there's a valid child block with a type (not appender).
		await expect(
			editor.canvas.locator(
				'[data-type="core/template-part"] [data-type]'
			)
		).not.toHaveCount( 0 );
	} );
} );

test.describe( 'undo across containers of different entities', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin, editor, page, requestUtils } ) => {
		// Lets a test keep the browser from running idle callbacks, which is
		// when blocks rendered in async mode catch up with store changes.
		await page.addInitScript( () => {
			const requestIdleCallback = window.requestIdleCallback;
			let heldCallbacks = null;
			window.requestIdleCallback = ( ...args ) => {
				if ( heldCallbacks ) {
					heldCallbacks.push( args );
					return 0;
				}
				return requestIdleCallback( ...args );
			};
			// Resolves once the idle callbacks scheduled before the hold have
			// run, so that none of them runs later.
			window.holdIdleCallbacks = () => {
				heldCallbacks ??= [];
				return new Promise( ( resolve ) =>
					requestIdleCallback( () => resolve() )
				);
			};
			window.releaseIdleCallbacks = () => {
				const callbacks = heldCallbacks ?? [];
				heldCallbacks = null;
				callbacks.forEach( ( args ) => requestIdleCallback( ...args ) );
			};
		} );

		for ( const part of [ 'A', 'B' ] ) {
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: `part-${ part.toLowerCase() }`,
				title: `Part ${ part }`,
				content: `<!-- wp:paragraph --><p>Part ${ part } text</p><!-- /wp:paragraph -->`,
			} );
		}

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		for ( const slug of [ 'part-a', 'part-b' ] ) {
			await editor.insertBlock( {
				name: 'core/template-part',
				attributes: { slug, theme: 'emptytheme' },
			} );
		}

		await expect( editor.canvas.getByText( 'Part B text' ) ).toBeVisible();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'undoes typing in each container in the reverse order', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const containerTexts = () =>
			page.evaluate( () => {
				const { getBlocksByName, getBlockOrder, getBlockAttributes } =
					window.wp.data.select( 'core/block-editor' );
				// The template also carries the theme's header part.
				return getBlocksByName( 'core/template-part' )
					.filter( ( clientId ) =>
						getBlockAttributes( clientId ).slug.startsWith(
							'part-'
						)
					)
					.map( ( clientId ) =>
						getBlockAttributes(
							getBlockOrder( clientId )[ 0 ]
						)?.content?.toString?.()
					);
			} );

		// A block that is neither visible nor selected renders in async mode:
		// it catches up with store changes only when the browser is idle.
		// Part B is made to count as off the canvas viewport, as it is until
		// visibility is first reported or when scrolled out of view, and
		// idle callbacks are held, as on a busy page or with a quick undo.
		// Part B holds the caret, so it still has to render each change it
		// sends to its entity, or it misses the undo that brings the entity
		// back to what it last rendered.
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.__unstableGetVisibleBlocks().size
				)
			)
			.toBeGreaterThan( 0 );
		await page.evaluate( () => {
			const { getBlocksByName, getBlockAttributes } =
				window.wp.data.select( 'core/block-editor' );
			const [ partB ] = getBlocksByName( 'core/template-part' ).filter(
				( clientId ) => getBlockAttributes( clientId ).slug === 'part-b'
			);
			window.wp.data
				.dispatch( 'core/block-editor' )
				.setBlockVisibility( { [ partB ]: false } );
		} );

		// A block overlay covers an unselected Template Part, so each
		// container is clicked before the paragraph inside it.
		for ( const part of [ 'A', 'B' ] ) {
			if ( part === 'B' ) {
				await page.evaluate( () => window.holdIdleCallbacks() );
			}

			await editor.canvas
				.getByRole( 'document', { name: `Block: Part ${ part }` } )
				.click();
			await editor.canvas.getByText( `Part ${ part } text` ).click();
			await pageUtils.pressKeys( 'End' );
			await page.keyboard.type( `-${ part.toLowerCase() }` );
		}

		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text-a', 'Part B text-b' ] );

		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text-a', 'Part B text' ] );

		await page.evaluate( () => window.releaseIdleCallbacks() );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text', 'Part B text' ] );
	} );
} );
