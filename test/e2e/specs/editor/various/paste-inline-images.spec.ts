import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE =
	'<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DwHwyhNAMAAP//AwBD/gT8AAAAAElFTkSuQmCC" width="20" height="20">';
const UPLOADED = /<img[^>]* src="http[^"]+\.png"[^>]*>/;

test.describe( 'Pasting inline images', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllMedia();
	} );

	test( 'should upload an image pasted next to text in a paragraph', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'Typed ' );
		pageUtils.setClipboardData( {
			plainText: 'before  after',
			html: `<p>before ${ IMAGE } after</p>`,
		} );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<p>Typed before <img[^>]* src="http[^>]*> after<\/p>/ );
		const content = await editor.getEditedPostContent();
		expect( content ).toMatch( /class="wp-image-\d+"/ );
		expect( content ).not.toMatch( /src="(data|blob):/ );

		// The upload is not an undo level of its own.
		await pageUtils.pressKeys( 'primary+z' );
		expect( await editor.getEditedPostContent() ).not.toContain( '<img' );
		await pageUtils.pressKeys( 'primaryShift+z' );
		expect( await editor.getEditedPostContent() ).toBe( content );

		// The caret stays after the pasted content.
		await page.keyboard.type( '!' );
		expect( await editor.getEditedPostContent() ).toContain(
			' after!</p>'
		);
	} );

	test( 'should remove the image if it cannot be uploaded', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await page.evaluate( () =>
			window.wp.data
				.dispatch( 'core/block-editor' )
				.updateSettings( { mediaUpload: undefined } )
		);
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'Typed ' );
		pageUtils.setClipboardData( {
			plainText: 'before',
			html: `<p>before ${ IMAGE }</p>`,
		} );
		await pageUtils.pressKeys( 'primary+v' );

		await expect(
			page
				.getByTestId( 'snackbar' )
				.filter( { hasText: 'The pasted image was removed' } )
		).toBeVisible();
		await page.keyboard.type( '!' );
		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<p>Typed before\s*!<\/p>/ );
	} );

	test( 'should upload images pasted as blocks, also in table cells', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		pageUtils.setClipboardData( {
			plainText: 'Heading\nText\nCell',
			html: `<h2>Heading<br>${ IMAGE }</h2><p>${ IMAGE }<br>Text</p><table><tbody><tr><td>Cell ${ IMAGE }</td></tr></tbody></table><h2>${ IMAGE }</h2>`,
		} );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll(
				async () =>
					( await editor.getEditedPostContent() ).match(
						new RegExp( UPLOADED, 'g' )
					)?.length
			)
			.toBe( 4 );
		const blocks = await editor.getBlocks();
		expect( blocks.map( ( { name } ) => name ) ).toEqual( [
			'core/heading',
			'core/paragraph',
			'core/table',
			'core/image',
		] );
		expect( await editor.getEditedPostContent() ).not.toMatch(
			/src="(data|blob):/
		);
	} );

	test( 'should upload images pasted in the post title', async ( {
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'textbox', { name: 'Add title' } )
			.click();
		pageUtils.setClipboardData( {
			plainText: 'Title\nText',
			html: `<h1>Title</h1><p>Text ${ IMAGE }</p>`,
		} );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<p>Text <img[^>]* src="http[^>]*><\/p>/ );
	} );

	test( 'should upload images pasted in the List View', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( { name: 'core/spacer' } );
		await pageUtils.pressKeys( 'access+o' );
		await page
			.getByRole( 'treegrid', { name: 'Block navigation structure' } )
			.getByRole( 'link', { name: 'Spacer' } )
			.focus();
		pageUtils.setClipboardData( {
			plainText: 'Text',
			html: `<p>Text ${ IMAGE }</p>`,
		} );
		await pageUtils.pressKeys( 'primary+v' );

		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<p>Text <img[^>]* src="http[^>]*><\/p>/ );
	} );

	test( 'should upload images dropped between blocks', async ( {
		editor,
	} ) => {
		await editor.insertBlock( { name: 'core/spacer' } );
		// Playwright cannot drag from outside the page.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Spacer' } )
			.evaluate( ( node, html ) => {
				const dataTransfer = new DataTransfer();
				dataTransfer.setData( 'text/html', html );
				node.dispatchEvent(
					new DragEvent( 'drop', {
						bubbles: true,
						cancelable: true,
						dataTransfer,
					} )
				);
			}, `<p>Text ${ IMAGE }</p>` );

		await expect
			.poll( editor.getEditedPostContent )
			.toMatch( /<p>Text <img[^>]* src="http[^>]*><\/p>/ );
	} );
} );
