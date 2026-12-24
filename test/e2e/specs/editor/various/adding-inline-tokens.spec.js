import { randomUUID } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'adding inline tokens', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should insert inline image', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		// Create a paragraph.
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();

		await page.keyboard.type( 'a ' );

		await editor.showBlockToolbar();
		await page.getByRole( 'button', { name: 'More' } ).click();
		await page.getByRole( 'menuitem', { name: 'Inline image' } ).click();

		const testImagePath = './assets/10x10_e2e_test_image_z9T8jK.png';
		const fileName = randomUUID();
		const tmpFileName = path.join( os.tmpdir(), fileName + '.png' );
		fs.copyFileSync( testImagePath, tmpFileName );
		await page
			.locator( '.media-modal .moxie-shim input[type=file]' )
			.setInputFiles( tmpFileName );

		// Insert the uploaded image.
		await page
			.getByRole( 'button', { name: 'Select', exact: true } )
			.click();

		// Check the content.
		const contentRegex = new RegExp(
			`a <img class="wp-image-\\d+" style="width:\\s*10px;?" src="[^"]+\\/${ fileName }\\.png" alt=""\\/?>`
		);
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: expect.stringMatching( contentRegex ) },
			},
		] );

		await pageUtils.pressKeys( 'shift+ArrowLeft' );

		await page.keyboard.press( 'Tab' );
		await expect(
			page.locator( 'role=spinbutton[name="Width"i]' )
		).toBeFocused();
		await page.getByRole( 'spinbutton', { name: 'Width' } ).fill( '20' );
		await page
			.getByRole( 'textbox', { name: 'Alternative text' } )
			.fill( 'Alt' );

		// Check the content.
		const contentRegex2 = new RegExp(
			`a <img class="wp-image-\\d+" style="width:\\s*20px;?" src="[^"]+\\/${ fileName }\\.png" alt="Alt"\\/?>`
		);

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: expect.stringMatching( contentRegex2 ) },
			},
		] );
	} );

	test( 'should keep other image attributes when editing the width', async ( {
		page,
		editor,
		pageUtils,
		requestUtils,
	} ) => {
		const { source_url: src } = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		const image = ( width ) =>
			`<img loading="lazy" data-id="1" class="wp-image-1" style="width: ${ width }px;" src="${ src }" alt="">`;
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: `a ${ image( 10 ) }` },
		} );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: `a ${ image( 10 ) }` } },
			] );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );
		await page.keyboard.press( 'Tab' );
		const width = page.getByRole( 'spinbutton', {
			name: 'Width',
			exact: true,
		} );
		await expect( width ).toBeFocused();
		await expect( width ).toHaveValue( '10' );
		await width.fill( '20' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: `a ${ image( 20 ) }` },
			},
		] );
	} );

	test( 'should set the width of an inline image in another unit', async ( {
		page,
		editor,
		pageUtils,
		requestUtils,
	} ) => {
		const { source_url: src } = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		const image = ( width ) =>
			`<img class="wp-image-1" style="width: ${ width };" src="${ src }" alt="">`;
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: `a ${ image( '10px' ) }` },
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );

		await page
			.getByRole( 'combobox', { name: 'Select unit' } )
			.selectOption( '%' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: `a ${ image( '10%' ) }` },
			},
		] );
	} );

	test( 'should keep the popover in place while editing an inline image', async ( {
		page,
		editor,
		pageUtils,
		requestUtils,
	} ) => {
		const { source_url: src } = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		const image = ( width, alt = '' ) =>
			`<img class="wp-image-1" style="width: ${ width };" src="${ src }" alt="${ alt }">`;
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: `a ${ image( '10px' ) }` },
		} );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Paragraph' } )
			.click();
		await page.keyboard.press( 'End' );
		await pageUtils.pressKeys( 'shift+ArrowLeft' );

		const slider = page.getByRole( 'slider', { name: 'Width' } );
		const popover = page.locator(
			'.block-editor-format-toolbar__image-popover'
		);
		await slider.focus();
		const initialBox = await popover.boundingBox();

		// The image grows, and the popover stays where it was.
		await slider.fill( '300' );
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: `a ${ image( '300px' ) }` } },
			] );
		expect( await popover.boundingBox() ).toEqual( initialBox );

		// The alternative text is typed a character at a time, to check that
		// the field keeps focus while the image updates.
		const alt = page.getByRole( 'textbox', { name: 'Alternative text' } );
		await alt.click();
		await page.keyboard.type( 'A cat' );
		await expect( alt ).toBeFocused();
		await expect
			.poll( editor.getBlocks )
			.toMatchObject( [
				{ attributes: { content: `a ${ image( '300px', 'A cat' ) }` } },
			] );
		expect( await popover.boundingBox() ).toEqual( initialBox );
	} );

	test( 'should select an inline image by clicking it @webkit @firefox', async ( {
		page,
		editor,
		requestUtils,
	} ) => {
		const { source_url: src } = await requestUtils.uploadMedia(
			'./assets/10x10_e2e_test_image_z9T8jK.png'
		);
		// Two images of different widths, so the popover shows which one is
		// selected.
		const image = ( width ) =>
			`<img class="wp-image-1" style="width: ${ width }px;" src="${ src }" alt="">`;
		await editor.insertBlock( {
			name: 'core/paragraph',
			attributes: { content: `a ${ image( 10 ) } b ${ image( 20 ) } c` },
		} );

		const images = editor.canvas.locator( 'img' );
		const width = page.getByRole( 'spinbutton', { name: 'Width' } );

		// A click on the image selects it and opens its popover.
		await images.first().click();
		await expect( width ).toHaveValue( '10' );

		// A click on another image moves the selection and the popover to
		// it, without going through the text in between.
		await images.last().click();
		await expect( width ).toHaveValue( '20' );
		await expect( width ).toBeInViewport();

		await images.first().click();
		await expect( width ).toHaveValue( '10' );
	} );
} );
