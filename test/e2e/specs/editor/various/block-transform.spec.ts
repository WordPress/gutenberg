import type { Locator, Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type {
	Editor,
	RequestUtils,
} from '@wordpress/e2e-test-utils-playwright';

type BlockRepresentation = Parameters< Editor[ 'insertBlock' ] >[ 0 ];

const getRotate = ( locator: Locator ) =>
	locator.evaluate(
		( element ) => window.getComputedStyle( element ).rotate
	);

const getScale = ( locator: Locator ) =>
	locator.evaluate( ( element ) => window.getComputedStyle( element ).scale );

const getTranslate = ( locator: Locator ) =>
	locator.evaluate(
		( element ) => window.getComputedStyle( element ).translate
	);

// Post content is a constrained layout, where a rotated block keeps its width.
const inFlowGroup = (
	innerBlocks: BlockRepresentation[]
): BlockRepresentation => ( {
	name: 'core/group',
	attributes: { layout: { type: 'default' } },
	innerBlocks,
} );

// Measured unrotated, so the gaps are those of the box in its container.
const getGaps = ( locator: Locator ) =>
	locator.evaluate( ( element: HTMLElement ) => {
		const { rotate } = element.style;
		element.style.rotate = 'none';
		const box = element.getBoundingClientRect();
		const line = (
			element.parentElement?.querySelector( 'p' ) as HTMLElement
		 ).getBoundingClientRect();
		element.style.rotate = rotate;
		return {
			start: Math.round( box.left - line.left ),
			end: Math.round( line.right - box.right ),
		};
	} );

async function showTransformControl( page: Page, name: RegExp ) {
	await page
		.getByRole( 'region', { name: 'Editor settings' } )
		.getByRole( 'button', { name: 'Transform options' } )
		.click();
	await page.getByRole( 'menuitemcheckbox', { name } ).click();
	await page.keyboard.press( 'Escape' );
}

test.describe( 'Transform block support', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// The theme opts into the transform tools with `appearanceTools`.
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'saves the rotation and fits the block to its content', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock(
			inFlowGroup( [
				{ name: 'core/heading', attributes: { content: 'Tilted' } },
				{ name: 'core/paragraph', attributes: { content: 'Level' } },
			] )
		);
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Heading' } )
		);
		await editor.openDocumentSettingsSidebar();
		await showTransformControl( page, /Rotation/ );
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'spinbutton', { name: 'Rotation' } )
			.fill( '30' );

		await expect
			.poll( editor.getEditedPostContent )
			.toContain(
				'<h2 class="wp-block-heading has-rotation" style="rotate:30deg">'
			);

		const editorHeading = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect.poll( () => getRotate( editorHeading ) ).toBe( '30deg' );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const heading = page.getByRole( 'heading', { name: 'Tilted' } );
		await expect( heading ).toHaveAttribute( 'style', 'rotate:30deg' );
		expect( await getRotate( heading ) ).toBe( '30deg' );
		expect(
			await heading.evaluate(
				( element: HTMLElement ) =>
					element.offsetWidth <
					( element.nextElementSibling as HTMLElement ).offsetWidth
			)
		).toBe( true );
	} );

	test( 'keeps the grid size of a rotated grid item', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { layout: { type: 'grid', columnCount: 2 } },
			innerBlocks: [
				{
					name: 'core/heading',
					attributes: {
						content: 'Tilted',
						style: { transform: { rotate: '4deg' } },
					},
				},
				{ name: 'core/paragraph', attributes: { content: 'Level' } },
			],
		} );

		const isSameWidthAsSibling = ( element: HTMLElement ) =>
			element.offsetWidth ===
			( element.nextElementSibling as HTMLElement ).offsetWidth;

		const editorHeading = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect.poll( () => getRotate( editorHeading ) ).toBe( '4deg' );
		await expect( editorHeading ).toHaveClass( /has-rotation/ );
		expect( await editorHeading.evaluate( isSameWidthAsSibling ) ).toBe(
			true
		);

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const heading = page.getByRole( 'heading', { name: 'Tilted' } );
		expect( await getRotate( heading ) ).toBe( '4deg' );
		await expect( heading ).toHaveClass( /has-rotation/ );
		expect( await heading.evaluate( isSameWidthAsSibling ) ).toBe( true );
	} );

	test( 'keeps the width of a rotated video', async ( { editor, page } ) => {
		await editor.insertBlock( {
			name: 'core/video',
			attributes: {
				src: 'https://example.com/video.mp4',
				caption: 'Caption',
				style: { transform: { rotate: '4deg' } },
			},
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'After' },
		} );

		const editorVideo = editor.canvas.locator( 'figure.wp-block-video' );
		await expect.poll( () => getRotate( editorVideo ) ).toBe( '4deg' );
		await expect( editorVideo ).not.toHaveClass( /has-rotation/ );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const video = page.locator( 'figure.wp-block-video' );
		expect( await getRotate( video ) ).toBe( '4deg' );
		await expect( video ).not.toHaveClass( /has-rotation/ );
		expect(
			await video.evaluate(
				( element: HTMLElement ) =>
					element.offsetWidth ===
					( element.nextElementSibling as HTMLElement ).offsetWidth
			)
		).toBe( true );
	} );

	test( 'keeps the width of rotated containers', async ( {
		editor,
		page,
	} ) => {
		const rotate = { transform: { rotate: '4deg' } };
		const paragraphs = [
			{ name: 'core/paragraph', attributes: { content: 'One' } },
			{ name: 'core/paragraph', attributes: { content: 'Two' } },
			{ name: 'core/paragraph', attributes: { content: 'Three' } },
		];
		await editor.insertBlock( {
			name: 'core/group',
			attributes: { className: 'is-plain', style: rotate },
			innerBlocks: [ paragraphs[ 0 ] ],
		} );
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				className: 'is-row',
				layout: {
					type: 'flex',
					flexWrap: 'nowrap',
					justifyContent: 'space-between',
				},
				style: rotate,
			},
			innerBlocks: paragraphs.slice( 0, 2 ),
		} );
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				className: 'is-grid',
				layout: { type: 'grid', columnCount: 3 },
				style: rotate,
			},
			innerBlocks: paragraphs,
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { className: 'is-level', content: 'Level' },
		} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const levelWidth = await page
			.locator( '.is-level' )
			.evaluate( ( element: HTMLElement ) => element.offsetWidth );
		for ( const className of [ 'is-plain', 'is-row', 'is-grid' ] ) {
			const group = page.locator( `.wp-block-group.${ className }` );
			expect( await getRotate( group ) ).toBe( '4deg' );
			await expect( group ).not.toHaveClass( /has-rotation/ );
			expect(
				await group.evaluate(
					( element: HTMLElement ) => element.offsetWidth
				)
			).toBe( levelWidth );
		}
	} );

	test( 'does not fit a block with a zero rotation', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				settings: {},
				styles: {
					blocks: {
						'core/heading': { transform: { rotate: '0deg' } },
					},
				},
			},
		} );

		try {
			await editor.insertBlock(
				inFlowGroup( [
					{
						name: 'core/heading',
						attributes: { content: 'Global' },
					},
					{
						name: 'core/heading',
						attributes: {
							content: 'Level',
							style: { transform: { rotate: '0deg' } },
						},
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'After' },
					},
				] )
			);

			await expect
				.poll( editor.getEditedPostContent )
				.toContain(
					'<h2 class="wp-block-heading" style="rotate:0deg">Level</h2>'
				);

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const isSameWidthAsSibling = ( element: HTMLElement ) =>
				element.offsetWidth ===
				( element.nextElementSibling as HTMLElement ).offsetWidth;
			for ( const name of [ 'Global', 'Level' ] ) {
				const heading = page.getByRole( 'heading', { name } );
				expect( await getRotate( heading ) ).toBe( '0deg' );
				await expect( heading ).not.toHaveClass( /has-rotation/ );
				expect( await heading.evaluate( isSameWidthAsSibling ) ).toBe(
					true
				);
			}
		} finally {
			await requestUtils.resetThemeGlobalStyles();
		}
	} );

	test( 'lets a zero rotation undo the fit of a Global Styles rotation', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				settings: {},
				styles: {
					blocks: {
						'core/heading': { transform: { rotate: '8deg' } },
					},
				},
			},
		} );

		try {
			await page.reload();
			await editor.insertBlock(
				inFlowGroup( [
					{
						name: 'core/heading',
						attributes: { content: 'Global' },
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'Between' },
					},
					{
						name: 'core/heading',
						attributes: {
							content: 'Level',
							style: { transform: { rotate: '0deg' } },
						},
					},
					{
						name: 'core/paragraph',
						attributes: { content: 'After' },
					},
				] )
			);

			const isSameWidthAsSibling = ( element: HTMLElement ) =>
				element.offsetWidth ===
				( element.nextElementSibling as HTMLElement ).offsetWidth;
			const editorHeadings = editor.canvas.getByRole( 'document', {
				name: 'Block: Heading',
			} );
			await expect
				.poll( () => getRotate( editorHeadings.first() ) )
				.toBe( '8deg' );
			expect(
				await editorHeadings.first().evaluate( isSameWidthAsSibling )
			).toBe( false );
			expect( await getRotate( editorHeadings.last() ) ).toBe( '0deg' );
			expect(
				await editorHeadings.last().evaluate( isSameWidthAsSibling )
			).toBe( true );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const global = page.getByRole( 'heading', { name: 'Global' } );
			expect( await getRotate( global ) ).toBe( '8deg' );
			expect( await global.evaluate( isSameWidthAsSibling ) ).toBe(
				false
			);
			const level = page.getByRole( 'heading', { name: 'Level' } );
			expect( await getRotate( level ) ).toBe( '0deg' );
			expect( await level.evaluate( isSameWidthAsSibling ) ).toBe( true );
		} finally {
			await requestUtils.resetThemeGlobalStyles();
		}
	} );

	test( 'keeps the width of a rotated fit text heading', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock(
			inFlowGroup( [
				{
					name: 'core/heading',
					attributes: {
						content: 'Fitted',
						fitText: true,
						style: { transform: { rotate: '10deg' } },
					},
				},
				{ name: 'core/paragraph', attributes: { content: 'After' } },
			] )
		);

		const isSameWidthAsSibling = ( element: HTMLElement ) =>
			element.offsetWidth ===
			( element.nextElementSibling as HTMLElement ).offsetWidth;
		const editorHeading = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect( editorHeading ).toHaveClass( /has-rotation/ );
		expect( await editorHeading.evaluate( isSameWidthAsSibling ) ).toBe(
			true
		);

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const heading = page.getByRole( 'heading', { name: 'Fitted' } );
		await expect( heading ).toHaveClass( /has-rotation/ );
		expect( await heading.evaluate( isSameWidthAsSibling ) ).toBe( true );
	} );

	test( 'moves a rotated heading to its text alignment in a column', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/columns',
			innerBlocks: [
				{
					name: 'core/column',
					innerBlocks: [
						{
							name: 'core/heading',
							attributes: {
								content: 'Centred',
								style: {
									typography: { textAlign: 'center' },
									transform: { rotate: '8deg' },
								},
							},
						},
						{
							name: 'core/heading',
							attributes: {
								content: 'Right',
								style: {
									typography: { textAlign: 'right' },
									transform: { rotate: '8deg' },
								},
							},
						},
						{
							name: 'core/paragraph',
							attributes: { content: 'Level' },
						},
					],
				},
				{ name: 'core/column' },
			],
		} );

		const expectPlaced = async ( centred: Locator, right: Locator ) => {
			const centredGaps = await getGaps( centred );
			expect( centredGaps.start ).toBeGreaterThan( 0 );
			expect(
				Math.abs( centredGaps.start - centredGaps.end )
			).toBeLessThanOrEqual( 1 );
			const rightGaps = await getGaps( right );
			expect( rightGaps.start ).toBeGreaterThan( 0 );
			expect( rightGaps.end ).toBe( 0 );
		};

		const editorHeadings = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect( editorHeadings.first() ).toHaveClass( /has-rotation/ );
		await expectPlaced( editorHeadings.first(), editorHeadings.last() );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		await expectPlaced(
			page.getByRole( 'heading', { name: 'Centred' } ),
			page.getByRole( 'heading', { name: 'Right' } )
		);
	} );

	test( 'keeps the width of a rotated heading in a constrained layout', async ( {
		editor,
		page,
	} ) => {
		const rotate = { transform: { rotate: '8deg' } };
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: 'Default', style: rotate },
		} );
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'Right',
				style: { ...rotate, typography: { textAlign: 'right' } },
			},
		} );
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				layout: { type: 'constrained', justifyContent: 'right' },
			},
			innerBlocks: [
				{
					name: 'core/heading',
					attributes: { content: 'Justified', style: rotate },
				},
				{ name: 'core/paragraph', attributes: { content: 'Inner' } },
			],
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Level' },
		} );

		const isFullWidth = ( element: HTMLElement ) => {
			const line = element.parentElement?.querySelector(
				':scope > p'
			) as HTMLElement;
			return element.offsetWidth === line.offsetWidth;
		};
		const editorHeadings = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect( editorHeadings ).toHaveCount( 3 );
		for ( const editorHeading of await editorHeadings.all() ) {
			await expect( editorHeading ).toHaveClass( /has-rotation/ );
			expect( await editorHeading.evaluate( isFullWidth ) ).toBe( true );
		}

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		for ( const name of [ 'Default', 'Right', 'Justified' ] ) {
			const heading = page.getByRole( 'heading', { name } );
			await expect( heading ).toHaveClass( /has-rotation/ );
			expect( await heading.evaluate( isFullWidth ) ).toBe( true );
		}
	} );

	test( 'keeps a rotated heading at its text alignment over its margins', async ( {
		editor,
		page,
	} ) => {
		const style = {
			transform: { rotate: '8deg' },
			spacing: { margin: { left: '48px', right: '48px' } },
		};
		await editor.insertBlock(
			inFlowGroup( [
				{
					name: 'core/heading',
					attributes: {
						content: 'Centred',
						style: {
							...style,
							typography: { textAlign: 'center' },
						},
					},
				},
				{
					name: 'core/heading',
					attributes: {
						content: 'Right',
						style: { ...style, typography: { textAlign: 'right' } },
					},
				},
				{ name: 'core/paragraph', attributes: { content: 'Level' } },
			] )
		);

		const expectPlaced = async ( centred: Locator, right: Locator ) => {
			const centredGaps = await getGaps( centred );
			expect( centredGaps.start ).toBeGreaterThan( 48 );
			expect(
				Math.abs( centredGaps.start - centredGaps.end )
			).toBeLessThanOrEqual( 1 );
			const rightGaps = await getGaps( right );
			expect( rightGaps.start ).toBeGreaterThan( 48 );
			expect( rightGaps.end ).toBe( 48 );
		};

		const editorHeadings = editor.canvas.getByRole( 'document', {
			name: 'Block: Heading',
		} );
		await expect( editorHeadings.first() ).toHaveClass( /has-rotation/ );
		await expectPlaced( editorHeadings.first(), editorHeadings.last() );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		await expectPlaced(
			page.getByRole( 'heading', { name: 'Centred' } ),
			page.getByRole( 'heading', { name: 'Right' } )
		);
	} );

	test( 'saves only the axis a user sets over a Global Styles axis', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				settings: {},
				styles: {
					blocks: {
						'core/group': {
							transform: { translate: { x: '30px' } },
						},
					},
				},
			},
		} );

		try {
			// Global Styles reach the editor when it loads.
			await page.reload();
			await editor.insertBlock( {
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Offset' },
					},
				],
			} );
			await editor.openDocumentSettingsSidebar();
			await showTransformControl( page, /Offset/ );

			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await expect(
				settings.getByRole( 'spinbutton', { name: 'X offset' } )
			).toHaveAttribute( 'placeholder', '30' );
			await settings
				.getByRole( 'spinbutton', { name: 'Y offset' } )
				.fill( '4' );

			await expect
				.poll( async () => {
					const [ block ] = await editor.getBlocks();
					return block.attributes.style;
				} )
				.toEqual( {
					transform: { translate: { y: '4px' } },
				} );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			expect(
				await getTranslate( page.locator( '.wp-block-group' ) )
			).toBe( '30px 4px' );
		} finally {
			await requestUtils.resetThemeGlobalStyles();
		}
	} );

	test( 'offsets a heading on mobile only on the front end', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'Offset heading',
				style: {
					'@mobile': { transform: { translate: { y: '-4px' } } },
				},
			},
		} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const heading = page.getByRole( 'heading', {
			name: 'Offset heading',
		} );
		expect( await getTranslate( heading ) ).toBe( 'none' );
		await page.setViewportSize( { width: 400, height: 800 } );
		await expect.poll( () => getTranslate( heading ) ).toBe( '0px -4px' );
	} );

	test( 'saves only the axis set on mobile and keeps the other one live', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			innerBlocks: [
				{ name: 'core/paragraph', attributes: { content: 'Offset' } },
			],
		} );
		await editor.openDocumentSettingsSidebar();
		await showTransformControl( page, /Offset/ );
		const settings = page.getByRole( 'region', {
			name: 'Editor settings',
		} );
		const xOffset = settings.getByRole( 'spinbutton', {
			name: 'X offset',
		} );
		const yOffset = settings.getByRole( 'spinbutton', {
			name: 'Y offset',
		} );
		await xOffset.fill( '66' );
		await yOffset.fill( '35' );

		const setView = async ( name: string ) => {
			await page
				.getByRole( 'button', { name: 'View', exact: true } )
				.click();
			await page.getByRole( 'menuitemradio', { name } ).click();
			const responsive = page.getByRole( 'menuitemcheckbox', {
				name: 'Responsive styles',
			} );
			if (
				name === 'Mobile' &&
				( await responsive.getAttribute( 'aria-checked' ) ) !== 'true'
			) {
				await responsive.click();
			}
			await page.keyboard.press( 'Escape' );
		};

		await setView( 'Mobile' );
		// The state inspector remounts its panels, so optional controls start hidden.
		await showTransformControl( page, /Offset/ );
		await expect( yOffset ).toHaveAttribute( 'placeholder', '35' );
		await xOffset.fill( '21' );
		await setView( 'Desktop' );
		await yOffset.fill( '45' );

		await expect
			.poll( async () => {
				const [ block ] = await editor.getBlocks();
				return block.attributes.style;
			} )
			.toEqual( {
				transform: { translate: { x: '66px', y: '45px' } },
				'@mobile': { transform: { translate: { x: '21px' } } },
			} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const group = page.locator( '.wp-block-group' );
		expect( await getTranslate( group ) ).toBe( '66px 45px' );
		await page.setViewportSize( { width: 400, height: 800 } );
		await expect.poll( () => getTranslate( group ) ).toBe( '21px 45px' );
	} );

	test( 'shows a Global Styles scale and lets a heading override it', async ( {
		editor,
		page,
		requestUtils,
	} ) => {
		const stylesPostId =
			await requestUtils.getCurrentThemeGlobalStylesPostId();
		await requestUtils.rest( {
			method: 'POST',
			path: `/wp/v2/global-styles/${ stylesPostId }`,
			data: {
				id: stylesPostId,
				settings: {},
				styles: {
					blocks: {
						'core/heading': { transform: { scale: '120%' } },
					},
				},
			},
		} );

		try {
			// Global Styles reach the editor when it loads.
			await page.reload();
			await editor.insertBlock( {
				name: 'core/heading',
				attributes: { content: 'Inherited heading' },
			} );
			await editor.insertBlock( {
				name: 'core/heading',
				attributes: {
					content: 'Scaled heading',
					style: { transform: { scale: 0.8 } },
				},
			} );

			// The computed `scale` of `120%` is `1.2`.
			await expect
				.poll( () =>
					getScale(
						editor.canvas.locator( 'h2', {
							hasText: 'Inherited heading',
						} )
					)
				)
				.toBe( '1.2' );
			await expect
				.poll( () =>
					getScale(
						editor.canvas.locator( 'h2', {
							hasText: 'Scaled heading',
						} )
					)
				)
				.toBe( '0.8' );

			await editor.selectBlocks(
				editor.canvas
					.getByRole( 'document', { name: 'Block: Heading' } )
					.first()
			);
			await editor.openDocumentSettingsSidebar();
			const settings = page.getByRole( 'region', {
				name: 'Editor settings',
			} );
			await settings
				.getByRole( 'button', { name: 'Transform options' } )
				.click();
			await page
				.getByRole( 'menuitemcheckbox', { name: /Scale/ } )
				.click();
			await page.keyboard.press( 'Escape' );
			const scaleInput = settings.getByRole( 'spinbutton', {
				name: 'Scale',
			} );
			await expect( scaleInput ).toHaveValue( '1.2' );
			await scaleInput.focus();
			await page.keyboard.press( 'Tab' );
			const [ inheritedHeading ] = await editor.getBlocks();
			expect( inheritedHeading.attributes.style ).toBeUndefined();

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			expect(
				await getScale(
					page.getByRole( 'heading', { name: 'Inherited heading' } )
				)
			).toBe( '1.2' );
			expect(
				await getScale(
					page.getByRole( 'heading', { name: 'Scaled heading' } )
				)
			).toBe( '0.8' );
		} finally {
			await requestUtils.resetThemeGlobalStyles();
		}
	} );

	test( 'scales a heading on mobile only on the front end', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: {
				content: 'Scaled heading',
				style: {
					'@mobile': { transform: { scale: 0.9 } },
				},
			},
		} );

		const postId = await editor.publishPost();
		await page.goto( `/?p=${ postId }` );

		const heading = page.getByRole( 'heading', {
			name: 'Scaled heading',
		} );
		expect( await getScale( heading ) ).toBe( 'none' );
		await page.setViewportSize( { width: 400, height: 800 } );
		await expect.poll( () => getScale( heading ) ).toBe( '0.9' );
	} );

	test.describe( 'Image', () => {
		let uploadedMedia: Awaited<
			ReturnType< RequestUtils[ 'uploadMedia' ] >
		>;

		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllMedia();
			uploadedMedia = await requestUtils.uploadMedia(
				'./assets/10x10_e2e_test_image_z9T8jK.png'
			);
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.deleteAllMedia();
		} );

		test( 'transforms the whole block but not the enlarged image', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/image',
				attributes: {
					id: uploadedMedia.id,
					url: uploadedMedia.source_url,
					caption: 'Caption',
					lightbox: { enabled: true },
					style: {
						transform: {
							rotate: '10deg',
							translate: { x: '12px', y: '-6px' },
							scale: 1.5,
						},
					},
				},
			} );

			const editorFigure = editor.canvas.locator(
				'figure.wp-block-image'
			);
			await expect
				.poll( () => getRotate( editorFigure ) )
				.toBe( '10deg' );
			expect( await getTranslate( editorFigure ) ).toBe( '12px -6px' );
			expect( await getScale( editorFigure ) ).toBe( '1.5' );
			expect( await getRotate( editorFigure.locator( 'img' ) ) ).toBe(
				'none'
			);

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const figure = page.locator( 'figure.wp-block-image' );
			const image = figure.locator( 'img' );
			expect( await getRotate( figure ) ).toBe( '10deg' );
			expect( await getTranslate( figure ) ).toBe( '12px -6px' );
			expect( await getScale( figure ) ).toBe( '1.5' );
			expect( await getRotate( image ) ).toBe( 'none' );
			await expect( figure.locator( 'figcaption' ) ).toBeVisible();

			// The admin bar covers the top of the transformed figure.
			await figure.getByRole( 'button', { name: 'Enlarge' } ).focus();
			await page.keyboard.press( 'Enter' );
			const enlargedFigure = page
				.locator( '.wp-lightbox-overlay .lightbox-image-container' )
				.last()
				.locator( '.wp-block-image' );
			await expect( enlargedFigure ).toBeVisible();
			expect( await getRotate( enlargedFigure ) ).toBe( 'none' );
			expect( await getTranslate( enlargedFigure ) ).toBe( 'none' );
			expect( await getScale( enlargedFigure ) ).toBe( 'none' );
		} );

		test( 'fits a rotated image to its content in a flow layout only', async ( {
			editor,
			page,
		} ) => {
			const image = {
				name: 'core/image',
				attributes: {
					id: uploadedMedia.id,
					url: uploadedMedia.source_url,
					style: { transform: { rotate: '8deg' } },
				},
			};
			const paragraph = {
				name: 'core/paragraph',
				attributes: { content: 'Level' },
			};
			await editor.insertBlock( inFlowGroup( [ image, paragraph ] ) );
			await editor.insertBlock( image );
			await editor.insertBlock( paragraph );

			const getWidths = ( figures: Locator ) =>
				figures.evaluateAll( ( elements: HTMLElement[] ) =>
					elements.map( ( element ) => ( {
						figure: element.offsetWidth,
						image: element.querySelector( 'img' )!.offsetWidth,
						line: (
							element.parentElement!.querySelector(
								':scope > p'
							) as HTMLElement
						 ).offsetWidth,
					} ) )
				);
			const expectFitInFlowOnly = async ( figures: Locator ) => {
				await expect( figures ).toHaveCount( 2 );
				for ( const figure of await figures.all() ) {
					await expect( figure ).toHaveClass( /has-rotation/ );
				}
				await expect
					.poll( async () => {
						const [ flow, constrained ] =
							await getWidths( figures );
						return {
							flow: flow.figure === flow.image,
							constrained:
								constrained.figure === constrained.line,
						};
					} )
					.toEqual( { flow: true, constrained: true } );
			};

			await expectFitInFlowOnly(
				editor.canvas.locator( 'figure.wp-block-image' )
			);

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			await expectFitInFlowOnly(
				page.locator( 'figure.wp-block-image' )
			);
		} );

		test( 'wraps the caption of a rotated image to the image width', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/columns',
				innerBlocks: [
					{
						name: 'core/column',
						innerBlocks: [
							{
								name: 'core/image',
								attributes: {
									id: uploadedMedia.id,
									url: uploadedMedia.source_url,
									width: '40px',
									caption:
										'A caption much wider than the image itself',
									style: { transform: { rotate: '8deg' } },
								},
							},
						],
					},
					{ name: 'core/column' },
				],
			} );

			const fitsImage = ( element: HTMLElement ) =>
				element.offsetWidth ===
					element.querySelector( 'img' )!.offsetWidth &&
				element.querySelector( 'figcaption' )!.offsetWidth ===
					element.offsetWidth;

			const editorFigure = editor.canvas.locator(
				'figure.wp-block-image'
			);
			await expect( editorFigure ).toHaveClass( /has-rotation/ );
			await expect
				.poll( () => editorFigure.evaluate( fitsImage ) )
				.toBe( true );

			const postId = await editor.publishPost();
			await page.goto( `/?p=${ postId }` );

			const figure = page.locator( 'figure.wp-block-image' );
			await expect( figure ).toHaveClass( /has-rotation/ );
			expect( await figure.evaluate( fitsImage ) ).toBe( true );
		} );

		test( 'applies a Global Styles transform to the whole block', async ( {
			editor,
			page,
			requestUtils,
		} ) => {
			const stylesPostId =
				await requestUtils.getCurrentThemeGlobalStylesPostId();
			await requestUtils.rest( {
				method: 'POST',
				path: `/wp/v2/global-styles/${ stylesPostId }`,
				data: {
					id: stylesPostId,
					settings: {},
					styles: {
						blocks: {
							'core/image': { transform: { rotate: '5deg' } },
						},
					},
				},
			} );

			try {
				// Global Styles reach the editor when it loads.
				await page.reload();
				await editor.insertBlock( {
					name: 'core/image',
					attributes: {
						id: uploadedMedia.id,
						url: uploadedMedia.source_url,
						caption: 'Caption',
					},
				} );

				const editorFigure = editor.canvas.locator(
					'figure.wp-block-image'
				);
				await expect
					.poll( () => getRotate( editorFigure ) )
					.toBe( '5deg' );
				expect( await getRotate( editorFigure.locator( 'img' ) ) ).toBe(
					'none'
				);

				const postId = await editor.publishPost();
				await page.goto( `/?p=${ postId }` );

				const figure = page.locator( 'figure.wp-block-image' );
				expect( await getRotate( figure ) ).toBe( '5deg' );
				expect( await getRotate( figure.locator( 'img' ) ) ).toBe(
					'none'
				);
			} finally {
				await requestUtils.resetThemeGlobalStyles();
			}
		} );
	} );
} );
