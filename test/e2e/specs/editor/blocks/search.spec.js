const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Search', () => {
	test.beforeEach( async ( { admin, requestUtils } ) => {
		await requestUtils.deleteAllMenus();
		await admin.createNewPost();
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.deleteAllMenus(),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMenus();
	} );

	test( 'applies the width to the inside wrapper verbatim, whatever the unit', async ( {
		editor,
	} ) => {
		// The width used to be handed to a ResizableBox, which appended `px`
		// to any unit it did not recognise and turned `20em` into `20empx`.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: { style: { dimensions: { width: '20em' } } },
		} );

		const wrapper = editor.canvas.locator(
			'.wp-block-search__inside-wrapper'
		);

		await expect( wrapper ).toHaveAttribute( 'style', /width:\s*20em/ );
	} );

	test( 'sizes a floated block with a percentage width from its parent', async ( {
		editor,
	} ) => {
		// A floated block shrinks to fit its content, so a percentage on the
		// inner wrapper can't be resolved. The block takes the width instead.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'left',
				style: { dimensions: { width: '40%' } },
			},
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );
		await expect( block ).toHaveClass(
			/wp-block-search__percentage-width/
		);
		// A box floated beside it at the same percentage shows what 40% of
		// the block's container is, whatever the theme's layout.
		const [ blockWidth, expectedWidth ] = await block.evaluate(
			( element ) => {
				const probe = element.ownerDocument.createElement( 'div' );
				probe.style.cssText =
					'float: left; width: 40%; height: 1px; box-sizing: border-box;';
				element.parentElement.appendChild( probe );
				const width = probe.getBoundingClientRect().width;
				probe.remove();
				return [ element.getBoundingClientRect().width, width ];
			}
		);
		expect( Math.abs( blockWidth - expectedWidth ) ).toBeLessThan( 1 );
	} );

	test( 'leaves a floated block with a pixel width as it is', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'left',
				style: { dimensions: { width: '300px' } },
			},
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );
		await expect( block ).not.toHaveClass(
			/wp-block-search__percentage-width/
		);
		await expect( block ).not.toHaveAttribute(
			'style',
			/--wp--block-search--width/
		);
	} );

	test( 'keeps the field inside a floated percentage-width block with a minimum width and padding', async ( {
		editor,
	} ) => {
		// The block's padding counts toward its width, so the inner wrapper's
		// minimum width has to raise the block's minimum.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'left',
				style: {
					dimensions: { width: '10%', minWidth: '300px' },
					spacing: { padding: { left: '20px', right: '20px' } },
				},
			},
		} );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );
		const [ blockBox, wrapperBox ] = await block.evaluate( ( element ) =>
			[
				element,
				element.querySelector( '.wp-block-search__inside-wrapper' ),
			].map( ( node ) => {
				const { left, right, width } = node.getBoundingClientRect();
				return { left, right, width };
			} )
		);
		expect( Math.round( wrapperBox.width ) ).toBe( 300 );
		expect( wrapperBox.left ).toBeGreaterThanOrEqual( blockBox.left );
		expect( wrapperBox.right ).toBeLessThanOrEqual( blockBox.right );
	} );

	test( 'sizes a percentage-width block in a Navigation block the same in the editor and on the front end', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: { overlayMenu: 'mobile' },
			innerBlocks: [
				{
					name: 'core/search',
					attributes: {
						showLabel: false,
						style: { dimensions: { width: '50%' } },
					},
				},
			],
		} );

		// The share of its parent the block takes. The parent differs between
		// the editor and the front end, but both are the Navigation's items.
		const getShare = ( element ) =>
			element.getBoundingClientRect().width /
			element.parentElement.getBoundingClientRect().width;

		const editorShare = await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.evaluate( getShare );
		expect( editorShare ).toBeCloseTo( 0.5, 2 );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );
		const frontShare = await page
			.locator( '.wp-block-navigation .wp-block-search' )
			.evaluate( getShare );
		expect( frontShare ).toBeCloseTo( 0.5, 2 );
	} );

	test( 'leaves the width alone when the block has none set', async ( {
		editor,
	} ) => {
		// An inline width of `auto` would override anything coming from
		// Global Styles or the stylesheet. The border puts a `border-width`
		// declaration on the same element, so the assertion below has to tell
		// the two apart.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				buttonPosition: 'button-inside',
				style: { border: { width: '2px', style: 'solid' } },
			},
		} );

		const wrapper = editor.canvas.locator(
			'.wp-block-search__inside-wrapper'
		);

		await expect( wrapper ).toHaveAttribute( 'style', /border-width/ );
		await expect( wrapper ).not.toHaveAttribute(
			'style',
			/(?:^|;)\s*width:/
		);
	} );

	test( 'survives a width that is not a string', async ( { editor } ) => {
		// Hand-written or generated content can put a number here. The server
		// ignores it, and the editor has to do the same rather than throw.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: { style: { dimensions: { width: 350 } } },
		} );

		const searchBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );

		await expect( searchBlock ).toBeVisible();
		await expect(
			editor.canvas.locator( '.wp-block-search__inside-wrapper' )
		).not.toHaveAttribute( 'style', /(?:^|;)\s*width:/ );
	} );

	test( 'stores a pixel width after dragging the resize handle', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/search',
			attributes: { style: { dimensions: { width: '300px' } } },
		} );

		const searchBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );
		await searchBlock.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		await expect( handle ).toBeVisible();

		const handleBox = await handle.boundingBox();
		await page.mouse.move(
			handleBox.x + handleBox.width / 2,
			handleBox.y + handleBox.height / 2
		);
		await page.mouse.down();
		await page.mouse.move(
			handleBox.x + handleBox.width / 2 - 100,
			handleBox.y + handleBox.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ block ] = await editor.getBlocks();
		expect( block.attributes.style.dimensions.width ).toMatch( /^\d+px$/ );
		expect(
			parseInt( block.attributes.style.dimensions.width, 10 )
		).toBeLessThan( 300 );
	} );

	test( 'stops dragging at the minimum width', async ( { page, editor } ) => {
		await editor.insertBlock( {
			name: 'core/search',
			attributes: { style: { dimensions: { width: '400px' } } },
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		// Well past the 220px floor.
		await page.mouse.move(
			box.x + box.width / 2 - 300,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ block ] = await editor.getBlocks();
		expect( parseInt( block.attributes.style.dimensions.width, 10 ) ).toBe(
			220
		);
	} );

	test( "stops dragging at the block's own minimum when it is smaller", async ( {
		page,
		editor,
	} ) => {
		// The overlay takes its floor from the wrapper's resolved min-width, so
		// a minimum below the editor's default still has to hold.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				style: { dimensions: { minWidth: '50px', width: '400px' } },
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 - 500,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ block ] = await editor.getBlocks();
		expect( parseInt( block.attributes.style.dimensions.width, 10 ) ).toBe(
			50
		);
	} );

	test( 'stops dragging at a minimum width set as a percentage', async ( {
		page,
		editor,
	} ) => {
		// A computed `min-width` keeps its percentage, so the overlay's pixel
		// floor has to be worked out against the container. Read as pixels, a
		// 50% minimum becomes a 50px floor, and the drag runs far below the
		// width the block can actually reach.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				style: { dimensions: { minWidth: '50%', width: '400px' } },
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 - 350,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		// The drag has to stop where the block stops, so the width that is
		// stored is the width on screen.
		const wrapperBox = await editor.canvas
			.locator( '.wp-block-search__inside-wrapper' )
			.boundingBox();
		const storedWidth = parseInt(
			( await editor.getBlocks() )[ 0 ].attributes.style.dimensions.width,
			10
		);

		expect(
			Math.abs( storedWidth - wrapperBox.width )
		).toBeLessThanOrEqual( 1 );
		// Comfortably past the 220px floor in `editor.scss`, so the percentage
		// is what stopped the drag.
		expect( storedWidth ).toBeGreaterThan( 220 );
	} );

	test( "does not drag wider than the block's container", async ( {
		page,
		editor,
	} ) => {
		// Padding on the block makes the container's content box narrower than
		// its `clientWidth`, and `max-width: 100%` on the wrapper measures from
		// the content box.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				style: {
					spacing: { padding: { left: '60px', right: '60px' } },
					dimensions: { width: '300px' },
				},
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const containerWidth = await editor.canvas
			.locator( '.wp-block-search' )
			.evaluate( ( node ) => {
				const { paddingLeft, paddingRight } =
					node.ownerDocument.defaultView.getComputedStyle( node );
				return (
					node.clientWidth -
					parseFloat( paddingLeft ) -
					parseFloat( paddingRight )
				);
			} );

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 + 1200,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ block ] = await editor.getBlocks();
		expect(
			parseInt( block.attributes.style.dimensions.width, 10 )
		).toBeLessThanOrEqual( containerWidth );
	} );

	test( 'drags wider once its container has grown', async ( {
		page,
		editor,
	} ) => {
		// The Search fills its Column, so widening the Column changes nothing
		// on the Search's wrapper, which is the element being observed.
		await editor.insertBlock( {
			name: 'core/columns',
			innerBlocks: [
				{
					name: 'core/column',
					attributes: { width: '300px' },
					innerBlocks: [
						{
							name: 'core/search',
							attributes: {
								style: { dimensions: { width: '300px' } },
							},
						},
					],
				},
				{ name: 'core/column' },
			],
		} );
		const [ columns ] = await editor.getBlocks( { full: true } );
		const column = columns.innerBlocks[ 0 ];
		await page.evaluate(
			( clientId ) =>
				window.wp.data
					.dispatch( 'core/block-editor' )
					.updateBlockAttributes( clientId, { width: '600px' } ),
			column.clientId
		);

		const searchBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );
		await expect
			.poll( () => searchBlock.evaluate( ( node ) => node.clientWidth ) )
			.toBeGreaterThan( 500 );
		await searchBlock.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 + 100,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const blocks = await editor.getBlocks();
		expect(
			blocks[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.style
				.dimensions.width
		).toBe( '400px' );
	} );

	test( 'drags wider when aligned left, up to the theme limit', async ( {
		page,
		editor,
	} ) => {
		// A floated block shrinks to fit its wrapper. Twenty Twenty-One caps a
		// left-aligned block at 290px in the editor, which the drag has to stop at.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'left',
				style: { dimensions: { width: '250px' } },
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 + 300,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const wrapperBox = await editor.canvas
			.locator( '.wp-block-search__inside-wrapper' )
			.boundingBox();
		const storedWidth = parseInt(
			( await editor.getBlocks() )[ 0 ].attributes.style.dimensions.width,
			10
		);
		expect( storedWidth ).toBeGreaterThan( 250 );
		expect(
			Math.abs( storedWidth - wrapperBox.width )
		).toBeLessThanOrEqual( 1 );
	} );

	test( 'stops dragging at a border-box maximum width, inside the padding', async ( {
		page,
		editor,
	} ) => {
		// With `border-box`, the block's 290px `max-width` includes its 40px of
		// padding, so the wrapper can only reach 250px.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'left',
				style: {
					dimensions: { width: '220px' },
					spacing: { padding: { left: '20px', right: '20px' } },
				},
			},
		} );
		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			const style = body.ownerDocument.createElement( 'style' );
			style.textContent =
				'.wp-block-search.wp-block-search { box-sizing: border-box; max-width: 290px; }';
			body.ownerDocument.head.appendChild( style );
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 + 300,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ block ] = await editor.getBlocks();
		expect( block.attributes.style.dimensions.width ).toBe( '250px' );
	} );

	test( 'drags wider in a Row', async ( { page, editor } ) => {
		// A Row item sized to fit shrinks to its wrapper.
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { layout: { type: 'flex', flexWrap: 'nowrap' } },
			innerBlocks: [
				{
					name: 'core/search',
					attributes: { style: { dimensions: { width: '300px' } } },
				},
			],
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const handle = editor.canvas.locator(
			'.components-resizable-box__handle-right'
		);
		const box = await handle.boundingBox();
		await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
		await page.mouse.down();
		await page.mouse.move(
			box.x + box.width / 2 + 100,
			box.y + box.height / 2,
			{ steps: 10 }
		);
		await page.mouse.up();

		const [ group ] = await editor.getBlocks();
		expect( group.innerBlocks[ 0 ].attributes.style.dimensions.width ).toBe(
			'400px'
		);
	} );

	test( 'keeps the handles on the block when it is narrower than the minimum', async ( {
		editor,
	} ) => {
		// The floor must not make the overlay wider than the block, or the
		// handles end up hanging past its edge. `editor.scss` keeps a 220px
		// min-width on the wrapper, so the block also needs a smaller minimum
		// of its own to get below that.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				style: { dimensions: { minWidth: '50px', width: '120px' } },
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const wrapper = editor.canvas.locator(
			'.wp-block-search__inside-wrapper'
		);
		const overlay = editor.canvas.locator( '.wp-block-search__resizer' );

		const wrapperBox = await wrapper.boundingBox();
		const overlayBox = await overlay.boundingBox();

		expect( Math.round( wrapperBox.width ) ).toBe( 120 );
		expect( Math.round( overlayBox.width ) ).toBe(
			Math.round( wrapperBox.width )
		);
	} );

	test( 'keeps the handles on the edges of a bordered wrapper', async ( {
		editor,
	} ) => {
		// The overlay is placed from inside the wrapper's border, so it has to
		// be pulled back by the border's width to cover the whole wrapper.
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				buttonPosition: 'button-inside',
				style: {
					border: { width: '10px' },
					dimensions: { width: '300px' },
				},
			},
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Search' } )
			.click();

		const wrapperBox = await editor.canvas
			.locator( '.wp-block-search__inside-wrapper' )
			.boundingBox();
		const overlayBox = await editor.canvas
			.locator( '.wp-block-search__resizer' )
			.boundingBox();

		expect( overlayBox.x ).toBeCloseTo( wrapperBox.x, 0 );
		expect( overlayBox.y ).toBeCloseTo( wrapperBox.y, 0 );
	} );

	test( 'should auto-configure itself to sensible defaults when inserted into a Navigation block', async ( {
		page,
		editor,
		requestUtils,
	} ) => {
		const createdMenu = await requestUtils.createNavigationMenu( {
			title: 'Test Menu',
			content: `<!-- wp:spacer -->
<div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div>
<!-- /wp:spacer -->`,
		} );

		await editor.insertBlock( {
			name: 'core/navigation',
			attributes: {
				ref: createdMenu?.id,
			},
		} );

		const navBlockInserter = editor.canvas
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.getByRole( 'button', { name: 'Add page' } );
		await navBlockInserter.click();

		await page
			.getByRole( 'button', { name: 'Add block' } )
			.filter( { hasText: 'Add block' } )
			.first()
			.click();

		// Click on the Search block option.
		await page.getByRole( 'option', { name: 'Search' } ).click();

		// Expect to see the Search block.
		const searchBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Search',
		} );

		await expect( searchBlock ).toBeVisible();

		// The only way to access the inner controlled blocks of the Navigation block
		// is to access the edited entity record for the associated Navigation Menu record.
		const editedMenuRecord = await page.evaluate( ( menuId ) => {
			return window.wp.data
				.select( 'core' )
				.getEditedEntityRecord( 'postType', 'wp_navigation', menuId );
		}, createdMenu?.id );

		// The 2nd block in the Navigation block is the Search block.
		const searchBlockAttributes = editedMenuRecord.blocks[ 1 ].attributes;

		expect( searchBlockAttributes ).toMatchObject( {
			showLabel: false,
			buttonUseIcon: true,
			buttonPosition: 'button-inside',
		} );
	} );
} );

test.describe( 'Search in a theme that caps aligned blocks', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwenty' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.activateTheme( 'twentytwentyone' ),
		] );
	} );

	test( "keeps a floated percentage-width block within the theme's maximum width", async ( {
		admin,
		editor,
		page,
	} ) => {
		// Twenty Twenty caps aligned blocks at wide viewports. The field must
		// not raise the block's minimum past that cap.
		await page.setViewportSize( { width: 1280, height: 900 } );
		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/search',
			attributes: {
				align: 'right',
				style: { dimensions: { width: '40%' } },
			},
		} );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const [ width, maxWidth, right, viewport ] = await page
			.locator( '.wp-block-search.alignright' )
			.evaluate( ( element ) => [
				element.getBoundingClientRect().width,
				parseFloat(
					element.ownerDocument.defaultView.getComputedStyle(
						element
					).maxWidth
				),
				element.getBoundingClientRect().right,
				element.ownerDocument.documentElement.clientWidth,
			] );
		expect( width ).toBeLessThanOrEqual( maxWidth + 1 );
		expect( right ).toBeLessThanOrEqual( viewport );
	} );
} );
