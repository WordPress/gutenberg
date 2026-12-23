/**
 * E2E coverage for suggesting in fields that are edited as rich text but
 * stored as a plain string, such as the Search block's label. They cannot hold
 * inline markers, so an edit there is an attribute suggestion.
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const SUMMARY = '.editor-collab-sidebar-panel__suggestion-summary';

async function switchIntent( page: any, intentLabel: string ) {
	await page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	const menuItem = page.getByRole( 'menuitemradio', {
		name: new RegExp( `^${ intentLabel }` ),
	} );
	await menuItem.waitFor( { state: 'visible', timeout: 10000 } );
	await menuItem.click();
	// `MenuItemsChoice` keeps its dropdown open on selection.
	await page.keyboard.press( 'Escape' );
}

// Call BEFORE the edit: attaching afterwards races the auto-save debounce.
function suggestionSavedPromise( page: any ) {
	return page.waitForResponse(
		( response: any ) =>
			/\/wp\/v2\/comments(\?|$|\/)/.test( response.url() ) &&
			[ 'POST', 'PUT' ].includes( response.request().method() ) &&
			response.ok()
	);
}

async function openNotesSidebar( page: any ) {
	const allNotesToggle = page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'All notes', exact: true } );
	if (
		( await allNotesToggle.getAttribute( 'aria-expanded' ) ) === 'false'
	) {
		await allNotesToggle.click();
	}
	return page.getByRole( 'region', { name: 'Editor settings' } );
}

// The value stored on the block, which a pending suggestion leaves alone.
function storedAttribute( page: any, attribute: string ) {
	return page.evaluate(
		( key: string ) =>
			window.wp.data.select( 'core/block-editor' ).getBlocks()[ 0 ]
				.attributes[ key ],
		attribute
	);
}

const FIELDS = [
	{
		field: 'the Search label',
		block: 'core/search',
		attribute: 'label',
		role: 'textbox',
		name: 'Label text',
	},
	{
		field: 'the Search button text',
		block: 'core/search',
		attribute: 'buttonText',
		role: 'textbox',
		name: 'Button text',
	},
	{
		field: 'the Read More link text',
		block: 'core/read-more',
		attribute: 'content',
		// The block is its own text field, so it is labelled as a block.
		role: 'document',
		name: 'Block: Read More',
	},
] as const;

test.describe( 'Suggestion mode: plain-text fields', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-suggestion-mode',
		] );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.setGutenbergExperiments( [] );
	} );

	for ( const { field, block, attribute, role, name } of FIELDS ) {
		for ( const decision of [ 'Accept', 'Reject' ] ) {
			test( `text typed in ${ field } is one suggestion: ${ decision }`, async ( {
				editor,
				page,
			} ) => {
				await editor.insertBlock( {
					name: block,
					attributes: { [ attribute ]: 'Look' },
				} );
				await switchIntent( page, 'Suggesting' );

				const textbox = editor.canvas.getByRole( role, { name } );
				await textbox.click();
				await page.keyboard.press( 'End' );
				const saved = suggestionSavedPromise( page );
				await page.keyboard.type( ' here' );
				await saved;

				await expect( textbox ).toHaveText( 'Look here' );
				expect( await storedAttribute( page, attribute ) ).toBe(
					'Look'
				);
				const sidebar = await openNotesSidebar( page );
				await expect( sidebar.locator( SUMMARY ) ).toHaveCount( 1 );
				await expect( sidebar.locator( SUMMARY ) ).toContainText(
					'here'
				);
				await expect(
					sidebar.getByText(
						'This suggestion is no longer in the post.'
					)
				).toBeHidden();

				await sidebar
					.getByRole( 'button', { name: `${ decision } suggestion` } )
					.click();
				await expect
					.poll( () => storedAttribute( page, attribute ) )
					.toBe( decision === 'Accept' ? 'Look here' : 'Look' );
				await expect( textbox ).toHaveText(
					decision === 'Accept' ? 'Look here' : 'Look'
				);
			} );
		}
	}

	test( 'Backspace, cut and paste in the Search label are suggested', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.insertBlock( {
			name: 'core/search',
			attributes: { label: 'Look here' },
		} );
		await switchIntent( page, 'Suggesting' );

		const label = editor.canvas.getByRole( 'textbox', {
			name: 'Label text',
		} );
		await label.click();
		await page.keyboard.press( 'End' );
		const saved = suggestionSavedPromise( page );
		await page.keyboard.press( 'Backspace' );
		await expect( label ).toHaveText( 'Look her' );

		await pageUtils.pressKeys( 'shift+ArrowLeft', { times: 4 } );
		await pageUtils.pressKeys( 'primary+x' );
		await expect( label ).toHaveText( 'Look' );

		await page.keyboard.press( 'Home' );
		await pageUtils.pressKeys( 'primary+v' );
		await expect( label ).toHaveText( /^\s?herLook$/ );
		await saved;

		expect( await storedAttribute( page, 'label' ) ).toBe( 'Look here' );
		const sidebar = await openNotesSidebar( page );
		await expect( sidebar.locator( SUMMARY ) ).toHaveCount( 1 );
	} );
} );
