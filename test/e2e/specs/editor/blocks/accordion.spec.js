const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Accordion', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should open by default when openByDefault is true', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/accordion',
			innerBlocks: [
				{
					name: 'core/accordion-item',
					attributes: { openByDefault: true },
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: { title: 'Accordion Title' },
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										content: 'Accordion Panel Content',
									},
								},
							],
						},
					],
				},
			],
		} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const accordionToggle = page.getByRole( 'button', {
			name: 'Accordion Title',
		} );
		await expect( accordionToggle ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		const accordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title',
		} );
		await expect( accordionPanel ).toBeVisible();
	} );

	test( 'should close other accordion items when autoclose is true', async ( {
		editor,
		page,
	} ) => {
		const accordionItems = Array.from( { length: 2 }, ( _, index ) => ( {
			name: 'core/accordion-item',
			// Open the first accordion item by default
			attributes: { openByDefault: index === 0 },
			innerBlocks: [
				{
					name: 'core/accordion-heading',
					attributes: { title: `Accordion Title ${ index + 1 }` },
				},
				{
					name: 'core/accordion-panel',
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: `Accordion Panel Content ${
									index + 1
								}`,
							},
						},
					],
				},
			],
		} ) );

		await editor.insertBlock( {
			name: 'core/accordion',
			attributes: { autoclose: true },
			innerBlocks: accordionItems,
		} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const firstAccordionToggle = page.getByRole( 'button', {
			name: 'Accordion Title 1',
		} );
		const firstAccordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title 1',
		} );
		const secondAccordionToggle = page.getByRole( 'button', {
			name: 'Accordion Title 2',
		} );
		const secondAccordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title 2',
		} );

		// Check that the first accordion item is open and the second is closed
		await expect( firstAccordionToggle ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect( secondAccordionToggle ).toHaveAttribute(
			'aria-expanded',
			'false'
		);
		await expect( firstAccordionPanel ).toBeVisible();
		await expect( secondAccordionPanel ).toBeHidden();

		// Click the second accordion item
		await secondAccordionToggle.click();

		// Check that the first accordion item is closed and the second is open
		await expect( firstAccordionToggle ).toHaveAttribute(
			'aria-expanded',
			'false'
		);
		await expect( firstAccordionPanel ).toBeHidden();
		await expect( secondAccordionToggle ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect( secondAccordionPanel ).toBeVisible();
	} );

	test( 'should open accordion panel by default when it contains the URL hash target', async ( {
		editor,
		page,
	} ) => {
		// Insert a tall spacer block to ensure anchor scrolling behaves as expected.
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '1000px' },
		} );
		await editor.insertBlock( {
			name: 'core/accordion',
			innerBlocks: [
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: { title: 'Accordion Title' },
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										anchor: 'target',
										content: 'Accordion Panel Content',
									},
								},
							],
						},
					],
				},
			],
		} );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }#target` );

		const accordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title',
		} );
		await expect( accordionPanel ).toBeVisible();
		const targetParagraph = page.locator( '#target' );
		await expect( targetParagraph ).toBeInViewport();
	} );

	test( 'should open accordion panel when clicking a link whose target is inside the panel', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content:
					'<a href="#target">Open panel and scroll to target</a>',
			},
		} );
		// Insert a tall spacer block to ensure anchor scrolling behaves as expected.
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '1000px' },
		} );
		await editor.insertBlock( {
			name: 'core/accordion',
			innerBlocks: [
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: { title: 'Accordion Title' },
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										anchor: 'target',
										content: 'Accordion Panel Content',
									},
								},
							],
						},
					],
				},
			],
		} );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const link = page.getByRole( 'link', {
			name: 'Open panel and scroll to target',
		} );
		const accordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title',
		} );
		const targetParagraph = page.locator( '#target' );

		await expect( accordionPanel ).toBeHidden();
		await link.click();
		await expect( accordionPanel ).toBeVisible();
		await expect( targetParagraph ).toBeInViewport();
	} );

	test( 'should persist the accordion heading level on items inserted before another item', async ( {
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/accordion',
			attributes: { headingLevel: 2 },
			innerBlocks: [
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: { title: 'Item 1', level: 2 },
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: { content: 'First panel' },
								},
							],
						},
					],
				},
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: { title: 'Item 2', level: 2 },
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: { content: 'Second panel' },
								},
							],
						},
					],
				},
			],
		} );

		// Accordion Item has little of its own click target in the canvas, so
		// select the heading first and then its parent item.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Accordion Heading' } )
			.filter( { hasText: 'Item 1' } )
			.click();
		await editor.clickBlockToolbarButton(
			'Select parent block: Accordion Item'
		);
		await editor.clickBlockOptionsMenuItem( 'Add before' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/accordion',
				attributes: { headingLevel: 2 },
				innerBlocks: [
					{
						name: 'core/accordion-item',
						innerBlocks: [
							{
								name: 'core/accordion-heading',
								attributes: { level: 2 },
							},
							{ name: 'core/accordion-panel' },
						],
					},
					{
						name: 'core/accordion-item',
						innerBlocks: [
							{
								name: 'core/accordion-heading',
								attributes: { title: 'Item 1', level: 2 },
							},
							{ name: 'core/accordion-panel' },
						],
					},
					{
						name: 'core/accordion-item',
						innerBlocks: [
							{
								name: 'core/accordion-heading',
								attributes: { title: 'Item 2', level: 2 },
							},
							{ name: 'core/accordion-panel' },
						],
					},
				],
			},
		] );
	} );

	test( 'should open accordion panel by default when its heading is the URL hash target', async ( {
		editor,
		page,
	} ) => {
		// Insert a tall spacer block to ensure anchor scrolling behaves as expected.
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '1000px' },
		} );
		await editor.insertBlock( {
			name: 'core/accordion',
			innerBlocks: [
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: {
								anchor: 'target',
								title: 'Accordion Title',
							},
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										content: 'Accordion Panel Content',
									},
								},
							],
						},
					],
				},
			],
		} );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }#target` );

		const accordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title',
		} );
		await expect( accordionPanel ).toBeVisible();
		const targetHeading = page.locator( '#target' );
		await expect( targetHeading ).toBeInViewport();
	} );

	test( 'should open accordion panel when clicking a link to its heading', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: {
				content:
					'<a href="#target">Open panel and scroll to heading</a>',
			},
		} );
		// Insert a tall spacer block to ensure anchor scrolling behaves as expected.
		await editor.insertBlock( {
			name: 'core/spacer',
			attributes: { height: '1000px' },
		} );
		await editor.insertBlock( {
			name: 'core/accordion',
			innerBlocks: [
				{
					name: 'core/accordion-item',
					innerBlocks: [
						{
							name: 'core/accordion-heading',
							attributes: {
								anchor: 'target',
								title: 'Accordion Title',
							},
						},
						{
							name: 'core/accordion-panel',
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										content: 'Accordion Panel Content',
									},
								},
							],
						},
					],
				},
			],
		} );
		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const link = page.getByRole( 'link', {
			name: 'Open panel and scroll to heading',
		} );
		const accordionPanel = page.getByRole( 'region', {
			name: 'Accordion Title',
		} );
		const targetHeading = page.locator( '#target' );

		await expect( accordionPanel ).toBeHidden();
		await link.click();
		await expect( accordionPanel ).toBeVisible();
		await expect( targetHeading ).toBeInViewport();
	} );
} );
