import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Placeholder (@firefox, @webkit)', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'is not affected by theme styles', async ( { editor } ) => {
		await editor.insertBlock( { name: 'core/table' } );
		const createButton = editor.canvas.getByRole( 'button', {
			name: 'Create Table',
			exact: true,
		} );
		const label = editor.canvas.getByText( 'Column count', {
			exact: true,
		} );
		await expect( createButton ).toBeVisible();
		const getStyles = async () => [
			await createButton.evaluate( ( element ) => {
				const { backgroundColor, color, padding, borderTopWidth } =
					window.getComputedStyle( element );
				return { backgroundColor, color, padding, borderTopWidth };
			} ),
			await label.evaluate( ( element ) => {
				const { fontFamily, letterSpacing, textTransform } =
					window.getComputedStyle( element );
				return { fontFamily, letterSpacing, textTransform };
			} ),
		];
		const styles = await getStyles();

		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			const style = body.ownerDocument.createElement( 'style' );
			style.textContent = `
				body { letter-spacing: 9px; }
				button { background: red !important; color: red !important; padding: 99px !important; border: 9px solid red !important; }
				label { font-family: cursive !important; text-transform: lowercase !important; }
			`;
			body.ownerDocument.head.append( style );
		} );

		expect( await getStyles() ).toEqual( styles );
	} );

	test( 'is a box that block styles can target', async ( { editor } ) => {
		await editor.insertBlock( { name: 'core/image' } );
		const content = editor.canvas.getByRole( 'group', {
			name: 'Placeholder: Image',
			exact: true,
		} );
		const getStyles = () =>
			content.evaluate( ( element ) => {
				const { host } = element.getRootNode() as ShadowRoot;
				const { backdropFilter, minHeight } =
					window.getComputedStyle( host );
				return {
					// The content fills the box, which draws nothing itself.
					width: host.clientWidth - element.clientWidth,
					height: host.clientHeight - element.clientHeight,
					overlay: window.getComputedStyle( host, '::before' )
						.content,
					backdropFilter,
					minHeight,
				};
			} );
		const styles = {
			width: 0,
			height: 0,
			overlay: 'none',
			backdropFilter: 'none',
		};
		await expect.poll( getStyles ).toMatchObject( styles );

		await editor.canvas.locator( 'body' ).evaluate( ( body ) => {
			const style = body.ownerDocument.createElement( 'style' );
			style.textContent =
				'.wp-block-image .components-placeholder { min-height: 555px; }';
			body.ownerDocument.head.append( style );
		} );

		await expect
			.poll( getStyles )
			.toEqual( { ...styles, minHeight: '555px' } );
	} );

	test( 'shares its style sheets with other placeholders', async ( {
		editor,
	} ) => {
		await editor.insertBlock( { name: 'core/table' } );
		await editor.insertBlock( { name: 'core/table' } );
		const createButtons = editor.canvas.getByRole( 'button', {
			name: 'Create Table',
			exact: true,
		} );
		await expect( createButtons ).toHaveCount( 2 );

		await expect
			.poll( () =>
				createButtons.evaluateAll( ( elements ) => {
					const [ first, second ] = elements.map(
						( element ) => element.getRootNode() as ShadowRoot
					);
					return {
						links: first.querySelectorAll( 'link' ).length,
						hasComponentStyles: first.adoptedStyleSheets.some(
							( { cssRules } ) =>
								Array.from( cssRules ).some( ( { cssText } ) =>
									cssText.startsWith( '.components-button ' )
								)
						),
						isShared: first.adoptedStyleSheets.every(
							( styleSheet, index ) =>
								styleSheet ===
								second.adoptedStyleSheets[ index ]
						),
					};
				} )
			)
			.toEqual( { links: 0, hasComponentStyles: true, isShared: true } );
	} );

	test( 'uses the style sheets of the admin page', async ( {
		editor,
		page,
	} ) => {
		// The browser can't read the rules of a style sheet from another origin.
		await page.route( 'https://example.org/plugin.css', ( route ) =>
			route.fulfill( {
				contentType: 'text/css',
				body: '.components-button { word-spacing: 5px; }',
			} )
		);
		await page.addStyleTag( {
			content: '.components-button { letter-spacing: 7px; }',
		} );
		await page.addStyleTag( { url: 'https://example.org/plugin.css' } );
		await editor.insertBlock( { name: 'core/table' } );
		const createButton = editor.canvas.getByRole( 'button', {
			name: 'Create Table',
			exact: true,
		} );

		await expect( createButton ).toHaveCSS( 'letter-spacing', '7px' );
		await expect( createButton ).toHaveCSS( 'word-spacing', '5px' );
	} );

	test( 'can be entered and exited with the keyboard', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block', exact: true } )
			.click();
		await page.keyboard.type( 'Before' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '/table' );
		await expect(
			page.getByRole( 'option', { name: 'Table', exact: true } )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Table',
			exact: true,
		} );
		const columnCount = editor.canvas.getByRole( 'spinbutton', {
			name: 'Column count',
			exact: true,
		} );
		const rowCount = editor.canvas.getByRole( 'spinbutton', {
			name: 'Row count',
			exact: true,
		} );
		const createButton = editor.canvas.getByRole( 'button', {
			name: 'Create Table',
			exact: true,
		} );

		// Inserting the block moves focus inside, where Tab stays.
		await expect( columnCount ).toBeFocused();
		await expect(
			editor.canvas.getByRole( 'group', {
				name: 'Placeholder: Table',
				exact: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Tab' );
		await expect( rowCount ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( createButton ).toBeFocused();
		await page.keyboard.press( 'Tab' );
		await expect( columnCount ).toBeFocused();
		await page.keyboard.press( 'Shift+Tab' );
		await expect( createButton ).toBeFocused();

		// Escape moves back to the block, a single stop for the arrow keys.
		await page.keyboard.press( 'Escape' );
		await expect( block ).toBeFocused();
		await page.keyboard.press( 'ArrowUp' );
		await expect
			.poll( editor.getFocusOwnerLabel )
			.toBe( 'Block: Paragraph' );
		await page.keyboard.press( 'ArrowDown' );
		await expect( block ).toBeFocused();

		for ( const key of [ 'Enter', 'Space', 'F2' ] ) {
			await page.keyboard.press( key );
			await expect( columnCount ).toBeFocused();
			await page.keyboard.press( 'Escape' );
			await expect( block ).toBeFocused();
		}
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{ name: 'core/paragraph', attributes: { content: 'Before' } },
			{ name: 'core/table', attributes: { body: [] } },
		] );

		await page.keyboard.press( 'Backspace' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Before' } },
			] );
	} );

	test( 'leaves Enter to the block when it has nothing to focus', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/table-of-contents' } );
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: Table of Contents',
				exact: true,
			} )
		).toBeFocused();

		await page.keyboard.press( 'Enter' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/table-of-contents' },
				{ name: 'core/paragraph', attributes: { content: '' } },
			] );
	} );

	test( 'leaves the arrow keys to its fields', async ( { editor, page } ) => {
		await editor.insertBlock( { name: 'core/table' } );
		const columnCount = editor.canvas.getByRole( 'spinbutton', {
			name: 'Column count',
			exact: true,
		} );
		await columnCount.click();
		await expect( columnCount ).toHaveValue( '2' );

		await page.keyboard.press( 'ArrowUp' );
		await expect( columnCount ).toHaveValue( '3' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await expect( columnCount ).toBeFocused();
		await page.keyboard.type( '1' );
		await expect( columnCount ).toHaveValue( '13' );
	} );

	test( 'keeps select all and paste in its text fields', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: 'Before' },
		} );
		await editor.insertBlock( { name: 'core/embed' } );
		const url = editor.canvas.getByRole( 'textbox', {
			name: 'Embed URL',
			exact: true,
		} );
		await url.click();
		pageUtils.setClipboardData( { plainText: 'pasted' } );
		await pageUtils.pressKeys( 'primary+v' );
		await page.keyboard.type( 'typed' );
		await pageUtils.pressKeys( 'primary+a', { times: 2 } );
		await page.keyboard.type( 'replaced' );

		await expect( url ).toHaveValue( 'replaced' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ name: 'core/paragraph', attributes: { content: 'Before' } },
				{ name: 'core/embed' },
			] );
	} );

	test( 'gets focus back from the toolbar and modals', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/html' } );
		const editButton = editor.canvas.getByRole( 'button', {
			name: 'Edit HTML',
			exact: true,
		} );
		await editButton.focus();

		await pageUtils.pressKeys( 'alt+F10' );
		await expect( editButton ).not.toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( editButton ).toBeFocused();

		await page.keyboard.press( 'Enter' );
		const dialog = page.getByRole( 'dialog', {
			name: 'Edit HTML',
			exact: true,
		} );
		await expect( dialog ).toBeVisible();
		await page.keyboard.press( 'Escape' );
		await expect( dialog ).toBeHidden();
		await expect( editButton ).toBeFocused();
	} );
} );
