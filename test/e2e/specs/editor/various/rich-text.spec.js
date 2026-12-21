const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'RichText (@firefox, @webkit)', () => {
	// The presets picked below are the active theme's, and not every spec that
	// switches theme switches back.
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should handle change in tag name gracefully', async ( {
		page,
		editor,
	} ) => {
		// Regression test: The heading block changes the tag name of its
		// RichText element. Historically this has been prone to breakage,
		// because the Editable component prevents rerenders, so React cannot
		// update the element by itself.
		//
		// See: https://github.com/WordPress/gutenberg/issues/3091
		await editor.insertBlock( { name: 'core/heading' } );

		// Open the block inspector sidebar and use variations to change level.
		await editor.openDocumentSettingsSidebar();
		await page
			.getByRole( 'radio', { name: 'Transform to Heading 3' } )
			.click();

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/heading',
				attributes: { level: 3 },
			},
		] );
	} );

	test( 'should apply formatting with primary shortcut', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'test' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+b' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>test</strong>' },
			},
		] );
	} );

	test( 'should apply formatting when selection is collapsed', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Some ' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'bold' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '.' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Some <strong>bold</strong>.' },
			},
		] );
	} );

	test( 'should apply multiple formats when selection is collapsed', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await pageUtils.pressKeys( 'primary+i' );
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+i' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '.' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong><em>1</em></strong>.' },
			},
		] );
	} );

	test( 'should not highlight more than one format', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( ' 2' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'primary+b' );

		const count = await editor.canvas
			.locator( ':root' )
			.evaluate(
				() =>
					document.querySelectorAll(
						'*[data-rich-text-format-boundary]'
					).length
			);
		expect( count ).toBe( 1 );
	} );

	test( 'should highlight the active format when the canvas root is the editing host', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		// With more than one block, the canvas root is the editing host and
		// has focus, not the field.
		await editor.insertBlock( { name: 'core/paragraph' } );
		await editor.insertBlock( { name: 'core/paragraph' } );
		await editor.canvas
			.locator( '[data-type="core/paragraph"]' )
			.first()
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'a' );

		expect(
			await editor.canvas
				.locator( ':root' )
				.evaluate( () => document.activeElement === document.body )
		).toBe( true );

		const boundary = editor.canvas.locator(
			'[data-rich-text-format-boundary]'
		);
		await expect( boundary ).toHaveCount( 1 );
		await expect( boundary ).not.toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0)'
		);
	} );

	test( 'should not highlight the format of a deselected block', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/heading',
			attributes: { content: '<strong>Heading text</strong> end' },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'a <em>italic</em> b' },
		} );
		const italic = editor.canvas.locator( 'em' );
		await italic.click();
		await expect( italic ).not.toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0)'
		);

		await page.keyboard.press( 'ArrowUp' );

		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Heading' } )
		).toHaveClass( /is-selected/ );
		await expect( italic ).toHaveCSS(
			'background-color',
			'rgba(0, 0, 0, 0)'
		);
	} );

	test( 'should return focus when pressing formatting button', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Some ' );
		await editor.clickBlockToolbarButton( 'Bold' );
		await page.keyboard.type( 'bold' );
		await editor.clickBlockToolbarButton( 'Bold' );
		await page.keyboard.type( '.' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'Some <strong>bold</strong>.' },
			},
		] );
	} );

	test( 'should transform backtick to code', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A `backtick`' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A <code>backtick</code>' },
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{ name: 'core/paragraph' },
		] );
	} );

	test( 'should undo backtick transform with backspace', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '`a`' );
		// Wait until the backtick transformation is recorded as an automatic change.
		await page.evaluate( () => new Promise( window.requestIdleCallback ) );
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '`a`' },
			},
		] );
	} );

	test( 'should retain focus after backspace-undo of heading prefix transform', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '## ' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [ { name: 'core/heading' } ] );

		await page.keyboard.press( 'Backspace' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [ { name: 'core/paragraph' } ] );

		await page.keyboard.type( 'hello' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '## hello' },
			},
		] );
	} );

	test( 'should not undo backtick transform with backspace after typing', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '`a`' );
		await page.keyboard.type( 'b' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.press( 'Backspace' );

		expect( await editor.getBlocks() ).toMatchObject( [] );
	} );

	test( 'should not undo backtick transform with backspace after selection change', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '`a`' );
		await page.evaluate( () => new Promise( window.requestIdleCallback ) );
		// Move inside format boundary.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Backspace' );

		expect( await editor.getBlocks() ).toMatchObject( [] );
	} );

	test( 'should not format text after code backtick', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A `backtick` and more.' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A <code>backtick</code> and more.' },
			},
		] );
	} );

	test( 'should keep backticks typed in inline code', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A `code`' );
		// Move into the end of the inline code.
		await page.keyboard.press( 'ArrowLeft' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A <code>code</code>' },
			},
		] );

		await page.keyboard.type( '`x`' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A <code>code`x`</code>' },
			},
		] );
	} );

	test( 'should transform when typing backtick over selection', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'A selection test.' );
		await page.keyboard.press( 'Home' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'ArrowRight' );
		await pageUtils.pressKeys( 'shiftAlt+ArrowRight' );
		await page.keyboard.type( '`' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A <code>selection</code> test.' },
			},
		] );

		await pageUtils.pressKeys( 'primary+z' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'A `selection` test.' },
			},
		] );
	} );

	test( 'should only mutate text data on input', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '3' );

		await editor.canvas.locator( ':root' ).evaluate( () => {
			let called;
			// Errors thrown here only reach the console, so collect them.
			window.errors = [];
			const { body } = document;
			const config = {
				attributes: true,
				childList: true,
				characterData: true,
				subtree: true,
			};

			const mutationObserver = new MutationObserver( ( records ) => {
				if ( called || records.length > 1 ) {
					window.errors.push( 'Typing should only mutate once.' );
				}

				records.forEach( ( record ) => {
					if ( record.type !== 'characterData' ) {
						window.errors.push(
							`Typing mutated more than character data: ${ record.type }`
						);
					}
				} );

				called = true;
			} );

			mutationObserver.observe( body, config );

			window.unsubscribes = [ () => mutationObserver.disconnect() ];

			document.addEventListener(
				'selectionchange',
				() => {
					function throwMultipleSelectionChange() {
						window.errors.push(
							'Typing should only emit one selection change event.'
						);
					}

					document.addEventListener(
						'selectionchange',
						throwMultipleSelectionChange,
						{
							once: true,
						}
					);

					window.unsubscribes.push( () => {
						document.removeEventListener(
							'selectionchange',
							throwMultipleSelectionChange
						);
					} );
				},
				{ once: true }
			);
		} );

		await page.keyboard.type( '4' );

		// The selection change event fires asynchronously, after the key
		// press. Its listener adds a second item to `window.unsubscribes`,
		// next to the one that disconnects the `mutationObserver`.
		await expect
			.poll(
				() =>
					editor.canvas
						.locator( ':root' )
						.evaluate( () => window.unsubscribes.length ),
				{
					message:
						'The selection change event listener was never called.',
				}
			)
			.toBe( 2 );

		const errors = await editor.canvas.locator( ':root' ).evaluate( () => {
			window.unsubscribes.forEach( ( unsubscribe ) => unsubscribe() );
			return window.errors;
		} );

		expect( errors ).toEqual( [] );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1<strong>2</strong>34' },
			},
		] );
	} );

	test( 'should not lose selection direction', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '23' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.down( 'Shift' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.up( 'Shift' );

		// There should be no selection. The following should insert "-" without
		// deleting the numbers.
		await page.keyboard.type( '-' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>1</strong>2-3' },
			},
		] );
	} );

	test( 'should handle Home and End keys', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '12' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.press( 'Home' );
		await page.keyboard.type( '-' );
		await page.keyboard.press( 'End' );
		await page.keyboard.type( '+' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '-<strong>12</strong>+' },
			},
		] );
	} );

	test( 'should update internal selection after fresh focus', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Tab' );
		await pageUtils.pressKeys( 'shift+Tab' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+b' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1<strong>2</strong>' },
			},
		] );
	} );

	test( 'should keep internal selection after blur (-webkit)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		// Simulate moving focus to a different app, then moving focus back,
		// without selection being changed.
		await editor.canvas.locator( ':root' ).evaluate( () => {
			const activeElement = document.activeElement;
			activeElement.blur();
			activeElement.focus();
		} );
		// Wait for the next animation frame, see the focus event listener in
		// RichText.
		await page.evaluate(
			() => new Promise( window.requestAnimationFrame )
		);
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+b' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1<strong>2</strong>' },
			},
		] );
	} );

	test( 'should split rich text on paste', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a1' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: '2‸b' },
			},
		] );
	} );

	test( 'should not split rich text on inline paste', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.type( '13' );
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '12‸3' },
			},
		] );
	} );

	test( 'should not split rich text on inline paste with formatting', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '3' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+x' );
		await page.keyboard.type( 'ab' );
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'a1<strong>2</strong>3‸b' },
			},
		] );
	} );

	test( 'should make bold after split and merge', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Backspace' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '2' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1<strong>2</strong>' },
			},
		] );
	} );

	test( 'should apply active formatting for inline paste', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '1' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '3' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'primary+c' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>13‸2</strong>3' },
			},
		] );
	} );

	test( 'should keep active formatting for input after an inline paste', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '123' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		pageUtils.setClipboardData( { plainText: 'a' } );
		await pageUtils.pressKeys( 'primary+v' );
		await pageUtils.pressKeys( 'primary+v' );
		await page.keyboard.type( 'b' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>1aab23</strong>' },
			},
		] );
	} );

	test( 'should not nest pasted text color in the active text color', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const mark = ( color, text ) =>
			`<mark style="background-color:rgba(0, 0, 0, 0)" class="has-inline-color has-${ color }-color">${ text }</mark>`;
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: mark( 'vivid-green-cyan', 'cd' ) },
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: mark( 'vivid-red', 'ab' ) },
		} );

		// Copy the red "b".
		await editor.canvas.getByText( 'ab', { exact: true } ).click();
		await pageUtils.pressKeys( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await pageUtils.pressKeys( 'primary+c' );

		// Paste it over all the green text.
		await pageUtils.pressKeys( 'ArrowRight' );
		await pageUtils.pressKeys( 'ArrowUp' );
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: mark( 'vivid-red', 'b' ) + '‸' },
			},
			{
				name: 'core/paragraph',
				attributes: { content: mark( 'vivid-red', 'ab' ) },
			},
		] );
	} );

	test( 'should not nest pasted italic in active italic, keeping the order', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '<em><strong>ab</strong></em>' },
		} );
		await editor.canvas.getByText( 'ab', { exact: true } ).click();
		await pageUtils.pressKeys( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		pageUtils.setClipboardData( { html: '<em>x</em>' } );
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<em><strong>ax</strong></em>‸' },
			},
		] );
	} );

	// For some reason, tabbing in the highlight popover doesn't work in WebKit.
	test( 'should preserve internal formatting (-webkit, -firefox)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		// Add text and select to color.
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+a' );
		await editor.clickBlockToolbarButton( 'More' );
		await page.locator( 'button:text("Text color")' ).click();

		// Initial focus is on the "Custom color picker".
		// Tab to black.
		await page.keyboard.press( 'Tab' );
		// Select color other than black.
		await page.keyboard.press( 'ArrowRight' );
		await page.keyboard.press( 'Enter' );

		const result = {
			name: 'core/paragraph',
			attributes: {
				content:
					'<mark style="background-color:rgba(0, 0, 0, 0)" class="has-inline-color has-dark-gray-color">1</mark>',
			},
		};

		expect( await editor.getBlocks() ).toMatchObject( [ result ] );

		// Dismiss color picker popover.
		await page.keyboard.press( 'Escape' );

		// Navigate to the block.
		await page.keyboard.press( 'Tab' );

		// Copy the colored text.
		await pageUtils.pressKeys( 'primary+c' );

		// Collapse the selection to the end.
		await page.keyboard.press( 'ArrowRight' );

		// Create a new paragraph.
		await page.keyboard.press( 'Enter' );

		// Paste the colored text.
		await pageUtils.pressKeys( 'primary+v' );

		expect( await editor.getBlocks() ).toMatchObject(
			Array( 2 ).fill( result )
		);
	} );

	test( 'should paste paragraph contents into list', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		// Create two lines of text in a paragraph.
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'shift+Enter' );
		await page.keyboard.type( '2' );

		// Select all and copy.
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+c' );

		// Collapse the selection to the end.
		await page.keyboard.press( 'ArrowRight' );

		// Create a list.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '* ' );

		// Paste paragraph contents.
		await pageUtils.pressKeys( 'primary+v' );
		// Ensure the selection is correct.
		await page.keyboard.type( '‸' );

		// The soft line break becomes an item break: line breaks entering
		// a list follow the paragraph-to-list conversion, like other
		// editors pasting text with line breaks over list items.
		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1<br>2' },
			},
			{
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: '1' },
					},
					{
						name: 'core/list-item',
						attributes: { content: '2‸' },
					},
				],
			},
		] );
	} );

	test( 'should paste list contents into paragraph', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		// Create an indented list of two lines.
		await page.keyboard.type( '* 1' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( ' 2' );

		// Select all text.
		await pageUtils.pressKeys( 'primary+a' );
		// Select the nested list.
		await pageUtils.pressKeys( 'primary+a' );
		// Select the parent list item.
		await pageUtils.pressKeys( 'primary+a' );
		// Select all the parent list item text.
		await pageUtils.pressKeys( 'primary+a' );
		// Select the entire list.
		await pageUtils.pressKeys( 'primary+a' );
		await pageUtils.pressKeys( 'primary+c' );

		await page.keyboard.press( 'Enter' );

		// Paste paragraph contents.
		await pageUtils.pressKeys( 'primary+v' );

		expect( await editor.getBlocks() ).toMatchObject(
			Array( 2 ).fill( {
				name: 'core/list',
				innerBlocks: [
					{
						name: 'core/list-item',
						attributes: { content: '1' },
						innerBlocks: [
							{
								name: 'core/list',
								innerBlocks: [
									{
										name: 'core/list-item',
										attributes: { content: '2' },
									},
								],
							},
						],
					},
				],
			} )
		);
	} );

	test( 'should navigate around emoji', async ( { page, editor } ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '🍓' );
		// Only one press on arrow left should be required to move in front of
		// the emoji.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( '1' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '1🍓' },
			},
		] );
	} );

	test( 'should run input rules after composition end', async ( {
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		// Playwright doesn't support composition, so emulate it by inserting
		// text in the DOM directly, setting selection in the right place, and
		// firing `compositionend`.
		// See https://github.com/puppeteer/puppeteer/issues/4981.
		await editor.canvas.locator( ':root' ).evaluate( async () => {
			// Composition happens at the caret, which may be inside an
			// editable element while a wrapper editing host holds focus.
			const selection = window.getSelection();
			const { anchorNode } = selection;
			const editable = (
				anchorNode.nodeType === anchorNode.ELEMENT_NODE
					? anchorNode
					: anchorNode.parentElement
			).closest( '[contenteditable="true"]' );
			editable.textContent = '`a`';
			// The `selectionchange` and `compositionend` events should run in separate event
			// loop ticks to process all data store updates in time. Native events would be
			// scheduled the same way.
			selection.selectAllChildren( editable );
			selection.collapseToEnd();
			await new Promise( ( r ) => setTimeout( r, 0 ) );
			editable.dispatchEvent( new CompositionEvent( 'compositionend' ) );
		} );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<code>a</code>' },
			},
		] );
	} );

	test( 'should navigate consecutive format boundaries', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( '1' );
		await pageUtils.pressKeys( 'primary+b' );
		await pageUtils.pressKeys( 'primary+i' );
		await page.keyboard.type( '2' );
		await pageUtils.pressKeys( 'primary+i' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>1</strong><em>2</em>' },
			},
		] );

		// Should move into the second format.
		await page.keyboard.press( 'ArrowLeft' );
		// Should move to the start of the second format.
		await page.keyboard.press( 'ArrowLeft' );
		// Should move between the first and second format.
		await page.keyboard.press( 'ArrowLeft' );

		await page.keyboard.type( '-' );

		expect( await editor.getBlocks() ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '<strong>1</strong>-<em>2</em>' },
			},
		] );
	} );

	test( 'should not focus the text when clicking the padding of a flex group', async ( {
		page,
		editor,
	} ) => {
		await editor.insertBlock( {
			name: 'core/group',
			attributes: {
				layout: { type: 'flex', orientation: 'vertical' },
				style: {
					spacing: {
						padding: {
							top: '60px',
							right: '40px',
							bottom: '60px',
							left: '40px',
						},
					},
				},
			},
			innerBlocks: [
				{
					name: 'core/paragraph',
					attributes: { content: 'Inside' },
				},
			],
		} );
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Outside' },
		} );
		await editor.canvas.getByText( 'Outside' ).click();

		const group = editor.canvas.locator( '[data-type="core/group"]' );
		const box = await group.boundingBox();
		// Click inside the group's top padding, above the paragraph.
		await page.mouse.click( box.x + box.width / 2, box.y + 20 );

		await expect( group ).toBeFocused();
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.getSelectedBlock()?.name
				)
			)
			.toBe( 'core/group' );

		// Click the padding again while the group already has focus but is
		// no longer selected, so the click does not move focus.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);
		await page.mouse.click( box.x + box.width / 2, box.y + 20 );
		await expect( group ).toBeFocused();

		// The paragraph must not have received the caret.
		await page.keyboard.type( 'x' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/group',
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Inside' },
					},
				],
			},
			{ name: 'core/paragraph', attributes: { content: 'Outside' } },
		] );
	} );

	test( 'should replace selected non-breaking spaces from the toolbar', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		const button = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', {
				name: 'Replace non-breaking space',
				exact: true,
			} );

		await editor.insertBlock( { name: 'core/paragraph' } );
		await page.keyboard.type( 'one' );
		await pageUtils.pressKeys( 'primaryShift+Space' );
		await editor.showBlockToolbar();
		await expect( button ).toBeVisible();

		await page.keyboard.type( 'two' );
		await pageUtils.pressKeys( 'primaryShift+Space' );
		await page.keyboard.type( 'three' );
		await editor.showBlockToolbar();
		await expect( button ).toHaveCount( 0 );

		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 6 } );
		await button.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one\u00a0two three' },
			},
		] );
		await expect( button ).toHaveCount( 0 );

		await page.keyboard.type( '!' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one\u00a0two!' },
			},
		] );
	} );

	test( 'should replace the non-breaking spaces on both sides of the caret', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		const toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );

		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'one\u00a0\u00a0two' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await pageUtils.pressKeys( 'End' );
		// Between the two non-breaking spaces.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 4 } );
		await editor.showBlockToolbar();
		await toolbar
			.getByRole( 'button', {
				name: 'Replace non-breaking spaces',
				exact: true,
			} )
			.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one two' },
			},
		] );
	} );

	test( 'should remove non-breaking spaces that would collapse when replaced', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		const toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );

		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'one \u00a0 two' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await pageUtils.pressKeys( 'End' );
		// After the non-breaking space.
		await pageUtils.pressKeys( 'ArrowLeft', { times: 4 } );
		await editor.showBlockToolbar();
		await toolbar
			.getByRole( 'button', {
				name: 'Replace non-breaking space',
				exact: true,
			} )
			.click();
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one  two' },
			},
		] );

		await page.keyboard.type( '!' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: 'one ! two' },
			},
		] );

		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: '\u00a0one\u00a0\u00a0two\u00a0' },
		} );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.last()
			.click();
		await pageUtils.pressKeys( 'primary+a' );
		await editor.showBlockToolbar();
		await toolbar
			.getByRole( 'button', {
				name: 'Replace non-breaking spaces',
				exact: true,
			} )
			.click();
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: 'one ! two' } },
				{ attributes: { content: 'one two' } },
			] );
	} );

	test( 'should delete all content of a block', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'Hello' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Hello' } },
			] );

		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( 'x' );

		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'x' } },
			] );
	} );

	test( 'should delete all content of a block with siblings', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		// A block with siblings is edited through the canvas wrapper as the
		// editing host, where WebKit removes the whole element.
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'First' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Hello' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Hello' } },
		] );

		await pageUtils.pressKeys( 'primary+a' );
		await page.keyboard.press( 'Backspace' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: '' } },
		] );

		await page.keyboard.type( 'x' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'x' } },
		] );
	} );

	test( 'should delete all content of a block with siblings from the Edit menu', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( 'First' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'Hello' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'Hello' } },
		] );

		await pageUtils.pressKeys( 'primary+a' );
		// Runs the command of Edit > Delete, which has no Backspace or Delete
		// key press, on every platform.
		await editor.canvas
			.locator( 'body' )
			.evaluate( ( body ) => body.ownerDocument.execCommand( 'delete' ) );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: '' } },
		] );

		await page.keyboard.type( 'x' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'First' } },
			{ name: 'core/paragraph', attributes: { content: 'x' } },
		] );
	} );

	test( 'should show the value the block keeps', async ( {
		page,
		editor,
	} ) => {
		// Replaces "(c)" and refuses more than 5 characters.
		await page.evaluate( () => {
			const { RichText, useBlockProps } = window.wp.blockEditor;
			window.wp.blocks.registerBlockType( 'test/short-text', {
				apiVersion: 3,
				title: 'Short text',
				attributes: { content: { type: 'string' } },
				edit: ( { attributes, setAttributes } ) =>
					window.wp.element.createElement( RichText, {
						...useBlockProps(),
						value: attributes.content,
						onChange( content ) {
							if ( content.length <= 5 ) {
								setAttributes( {
									content: content.replace( '(c)', '©' ),
								} );
							}
						},
					} ),
				save: () => null,
			} );
		} );
		await editor.insertBlock( { name: 'test/short-text' } );
		const field = editor.canvas.getByRole( 'document', {
			name: 'Block: Short text',
			exact: true,
		} );

		await page.keyboard.type( '(c)hello' );
		await expect( field ).toHaveText( '©hell' );

		// The caret stays in place when a character is refused.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.type( 'x' );
		await page.keyboard.press( 'Backspace' );
		await page.keyboard.type( 'y' );
		await expect( field ).toHaveText( '©heyl' );
	} );

	test( 'should keep plain text when a change is refused', async ( {
		page,
		editor,
	} ) => {
		await page.evaluate( () => {
			const { PlainText, useBlockProps } = window.wp.blockEditor;
			window.wp.blocks.registerBlockType( 'test/short-plain-text', {
				apiVersion: 3,
				title: 'Short plain text',
				attributes: { content: { type: 'string' } },
				edit: ( { attributes, setAttributes } ) =>
					window.wp.element.createElement( PlainText, {
						...useBlockProps(),
						__experimentalVersion: 2,
						value: attributes.content,
						onChange( content ) {
							if ( content.length <= 5 ) {
								setAttributes( { content } );
							}
						},
					} ),
				save: () => null,
			} );
		} );
		await editor.insertBlock( { name: 'test/short-plain-text' } );
		await page.keyboard.type( 'a<b>cd' );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Short plain text',
				exact: true,
			} )
		).toHaveText( 'a<b>c' );
	} );
} );
