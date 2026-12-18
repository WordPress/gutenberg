import type { Page } from '@playwright/test';
import {
	test,
	expect,
	type Editor,
} from '@wordpress/e2e-test-utils-playwright';

async function registerBlock( page: Page, valueAttribute: object ) {
	await page.evaluate( ( attribute ) => {
		const { wp } = window as any;
		const { registerBlockType } = wp.blocks;
		const { useBlockProps, RichText } = wp.blockEditor;
		const { createElement: el } = wp.element;
		const { create } = wp.richText;
		// What the parent keeps of a change.
		const answers: Record< string, ( newValue: any, value: any ) => any > =
			{
				ignore: ( newValue, value ) => value,
				limit: ( newValue, value ) =>
					create( { html: newValue.toString() } ).text.length > 5
						? value
						: newValue,
				removeABC: ( newValue ) =>
					newValue.toString().replace( 'abc', '' ),
			};
		registerBlockType( 'test/controlled-rich-text', {
			apiVersion: 3,
			title: 'Controlled RichText',
			attributes: { value: attribute, answer: { type: 'string' } },
			edit: function Edit( { attributes, setAttributes }: any ) {
				const { value, answer } = attributes;
				return el( RichText, {
					...useBlockProps(),
					identifier: 'value',
					value,
					onChange: ( newValue: any ) =>
						setAttributes( {
							value: answers[ answer ]( newValue, value ),
						} ),
				} );
			},
			save: ( { attributes }: any ) =>
				el( RichText.Content, {
					tagName: 'div',
					value: attributes.value,
				} ),
		} );
	}, valueAttribute );
}

// Reads the block attribute, the text in the field, and the selection in the
// store and in the field.
async function getField( page: Page, editor: Editor ) {
	const field = editor.canvas.getByRole( 'document', {
		name: 'Block: Controlled RichText',
	} );
	return {
		value: ( await editor.getBlocks() )[ 0 ].attributes.value,
		text: await field.evaluate( ( element ) => element.textContent ),
		storeSelection: await page.evaluate( () => {
			const { getSelectionStart, getSelectionEnd } = (
				window as any
			 ).wp.data.select( 'core/block-editor' );
			return [ getSelectionStart().offset, getSelectionEnd().offset ];
		} ),
		fieldSelection: await field.evaluate( ( element ) => {
			const selection =
				element.ownerDocument.defaultView!.getSelection()!;
			if ( ! selection.rangeCount ) {
				return null;
			}
			const range = selection.getRangeAt( 0 );
			const before = range.cloneRange();
			before.selectNodeContents( element );
			before.setEnd( range.startContainer, range.startOffset );
			const start = before.toString().length;
			return [ start, start + range.toString().length ];
		} ),
	};
}

// The field is in sync: both selections are the same.
function state( value: string, selection: number[], text = value ) {
	return {
		value,
		text,
		storeSelection: selection,
		fieldSelection: selection,
	};
}

[
	{ type: 'string', source: 'html', selector: 'div' },
	{ type: 'rich-text', source: 'rich-text', selector: 'div' },
].forEach( ( valueAttribute ) => {
	test.describe( `RichText controlled ${ valueAttribute.type } value`, () => {
		test.beforeEach( async ( { admin, page } ) => {
			await admin.createNewPost();
			await registerBlock( page, valueAttribute );
		} );

		test( 'keeps its value when the change is ignored', async ( {
			page,
			editor,
		} ) => {
			await editor.insertBlock( {
				name: 'test/controlled-rich-text',
				attributes: { answer: 'ignore', value: 'asd' },
			} );
			await page.keyboard.press( 'ArrowRight' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'asd', [ 1, 1 ] ) );

			await page.keyboard.type( 'xyz' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'asd', [ 1, 1 ] ) );

			await page.keyboard.press( 'Backspace' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'asd', [ 1, 1 ] ) );

			await page.keyboard.press( 'Shift+ArrowRight' );
			await page.keyboard.type( 'x' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'asd', [ 1, 2 ] ) );
		} );

		test( 'refuses text over a limit and accepts the rest', async ( {
			page,
			editor,
			pageUtils,
		} ) => {
			await editor.insertBlock( {
				name: 'test/controlled-rich-text',
				attributes: { answer: 'limit', value: 'h<strong>ell</strong>' },
			} );
			await page.keyboard.press( 'End' );
			await page.keyboard.press( 'ArrowRight' );
			await page.keyboard.type( 'o' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual(
					state( 'h<strong>ell</strong>o', [ 5, 5 ], 'hello' )
				);

			await pageUtils.pressKeys( 'ArrowLeft', { times: 3 } );
			const full = state( 'h<strong>ell</strong>o', [ 3, 3 ], 'hello' );
			await expect.poll( () => getField( page, editor ) ).toEqual( full );

			await page.keyboard.type( 'x' );
			await expect.poll( () => getField( page, editor ) ).toEqual( full );

			pageUtils.setClipboardData( { plainText: 'ABC' } );
			await pageUtils.pressKeys( 'primary+v' );
			await expect.poll( () => getField( page, editor ) ).toEqual( full );

			// The refused edits are not in the history.
			await pageUtils.pressKeys( 'primary+z' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'h<strong>ell</strong>', [ 4, 4 ], 'hell' ) );
			await pageUtils.pressKeys( 'primary+shift+z' );

			await page.keyboard.press( 'Backspace' );
			await page.keyboard.type( 'x' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual(
					state( 'h<strong>ell</strong>x', [ 5, 5 ], 'hellx' )
				);
		} );

		test( 'refuses composed text over a limit', async ( {
			page,
			editor,
		} ) => {
			await editor.insertBlock( {
				name: 'test/controlled-rich-text',
				attributes: { answer: 'limit', value: 'hello' },
			} );
			await page.keyboard.press( 'ArrowRight' );

			// CDP is only available in Chromium, which is the only project
			// this untagged test runs in.
			const cdpSession = await page.context().newCDPSession( page );
			await cdpSession.send( 'Input.imeSetComposition', {
				text: 'ほん',
				selectionStart: 2,
				selectionEnd: 2,
			} );
			await cdpSession.send( 'Input.insertText', { text: '本' } );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( 'hello', [ 1, 1 ] ) );
		} );

		test( 'keeps a valid caret when the change is changed', async ( {
			page,
			editor,
		} ) => {
			await editor.insertBlock( {
				name: 'test/controlled-rich-text',
				attributes: { answer: 'removeABC', value: '' },
			} );
			await page.keyboard.type( '1abc' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( '1', [ 1, 1 ] ) );

			await page.keyboard.type( '2' );
			await expect
				.poll( () => getField( page, editor ) )
				.toEqual( state( '12', [ 2, 2 ] ) );
		} );
	} );
} );
