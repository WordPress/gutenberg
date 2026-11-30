const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Format Library - Math', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should insert math format with LaTeX', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( 'equation: ' );

		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'equation: ',
				},
			},
		] );

		await page.keyboard.press( 'Tab' );
		await page.keyboard.type( 'x^2' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'equation: <math data-latex="x^2"><semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="application/x-tex">x^2</annotation></semantics></math>',
				},
			},
		] );

		// Test typing before.
		await pageUtils.pressKeys( 'shift+Tab' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( 'a' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'equation: a<math data-latex="x^2"><semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="application/x-tex">x^2</annotation></semantics></math>',
				},
			},
		] );

		// Test typing after.
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.type( 'b' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'equation: a<math data-latex="x^2"><semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="application/x-tex">x^2</annotation></semantics></math>b',
				},
			},
		] );

		// Test removing math element.
		await pageUtils.pressKeys( 'ArrowLeft' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await page.keyboard.press( 'Tab' );
		await page.keyboard.press( 'Backspace' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'equation: ab',
				},
			},
		] );
	} );

	test( 'should seed the math format from the current selection', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		// Type the LaTeX as plain text, then select it.
		await page.keyboard.type( 'equation: x^2' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 3 } );

		// Mark the selection as math.
		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();

		// The selected text should be used as the LaTeX and render immediately.
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'equation: <math data-latex="x^2"><semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="application/x-tex">x^2</annotation></semantics></math>',
				},
			},
		] );

		// Clicking the button again on the active object should revert it to
		// its LaTeX source, so the round-trip lands back on the original text.
		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'equation: x^2',
				},
			},
		] );

		// The restored text stays selected, so re-marking it as math without
		// reselecting should round-trip straight back to the math object.
		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'equation: <math data-latex="x^2"><semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="application/x-tex">x^2</annotation></semantics></math>',
				},
			},
		] );
	} );

	test( 'should keep LaTeX that cannot be parsed when saving', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		// Mark selected text that is not valid LaTeX as math.
		await page.keyboard.type( 'selected: \\frac{a}{' );
		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 9 } );
		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();

		// Type LaTeX with a missing closing brace into the math popover.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'typed: ' );
		await editor.clickBlockToolbarButton( 'More' );
		await page.getByRole( 'menuitem', { name: 'Math' } ).click();
		await page.keyboard.press( 'Tab' );
		await page.keyboard.type( '\\frac{1}{' );

		// The source is kept as text, so that it can be corrected later.
		const blocks = [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'selected: <math data-latex="\\frac{a}{"><semantics><mtext>\\frac{a}{</mtext><annotation encoding="application/x-tex">\\frac{a}{</annotation></semantics></math>',
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'typed: <math data-latex="\\frac{1}{"><semantics><mtext>\\frac{1}{</mtext><annotation encoding="application/x-tex">\\frac{1}{</annotation></semantics></math>',
				},
			},
		];

		expect( await editor.getBlocks() ).toMatchObject( blocks );

		// Both formulas survive saving and reloading the post.
		const postId = await editor.publishPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await expect.poll( editor.getBlocks ).toMatchObject( blocks );

		// The source is displayed, not only stored.
		const paragraphs = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await expect( paragraphs.first() ).toContainText(
			'selected: \\frac{a}{',
			{ useInnerText: true }
		);
		await expect( paragraphs.last() ).toContainText( 'typed: \\frac{1}{', {
			useInnerText: true,
		} );
	} );
} );
