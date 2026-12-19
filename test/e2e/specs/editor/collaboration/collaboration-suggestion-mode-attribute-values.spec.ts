/**
 * Suggestion mode with real-time collaboration peers (#73411): a value the
 * server stores filtered reaches a collaborator as typed. The note holds
 * `Q &amp; A` while the marker that syncs to the reviewer holds `Q & A`, and
 * accepting there lands the value the reviewer saw.
 */
import type { Page } from '@playwright/test';
import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import { test, expect } from './fixtures';

const SUGGESTION_EXPERIMENT = 'gutenberg-suggestion-mode';
const NO_UNFILTERED_HTML_PLUGIN =
	'gutenberg-test-suggestion-no-unfiltered-html';

/*
 * Toggles the Suggestion mode experiment without touching the collaboration
 * experiment the fixture manages.
 */
async function setSuggestionExperiment(
	requestUtils: RequestUtils,
	enabled: boolean
) {
	const settings = await requestUtils.rest< {
		'gutenberg-experiments'?: Record< string, boolean >;
	} >( { path: '/wp/v2/settings' } );
	const experiments = { ...( settings[ 'gutenberg-experiments' ] || {} ) };
	if ( enabled ) {
		experiments[ SUGGESTION_EXPERIMENT ] = true;
	} else {
		delete experiments[ SUGGESTION_EXPERIMENT ];
	}
	await requestUtils.rest( {
		path: '/wp/v2/settings',
		method: 'POST',
		data: { 'gutenberg-experiments': experiments },
	} );
}

async function switchIntent( page: Page, intentLabel: string ) {
	await page
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	await page
		.getByRole( 'menuitemradio', {
			name: new RegExp( `^${ intentLabel }` ),
		} )
		.click();
	await page.keyboard.press( 'Escape' );
}

function blockName( page: Page ) {
	return page.evaluate(
		() =>
			( window as any ).wp.data
				.select( 'core/block-editor' )
				.getBlocks()[ 0 ].attributes.metadata ?? {}
	);
}

test.describe( 'Suggestion mode proposed values with real-time collaboration', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activatePlugin( NO_UNFILTERED_HTML_PLUGIN );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await setSuggestionExperiment( requestUtils, false );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deactivatePlugin( NO_UNFILTERED_HTML_PLUGIN );
	} );

	test( 'a collaborator accepts a block name with an ampersand as typed', async ( {
		collaborationUtils,
		requestUtils,
		editor,
		page,
	} ) => {
		await setSuggestionExperiment( requestUtils, true );
		const post = await requestUtils.createPost( {
			title: 'A filtered proposal over sync',
			content:
				'<!-- wp:paragraph --><p>Questions and answers</p><!-- /wp:paragraph -->',
			status: 'draft',
			date_gmt: new Date().toISOString(),
		} );
		await collaborationUtils.openCollaborativeSession( post.id );
		const { page2 } = collaborationUtils;

		await switchIntent( page, 'Suggesting' );
		await editor.selectBlocks(
			editor.canvas.getByRole( 'document', { name: 'Block: Paragraph' } )
		);
		await editor.clickBlockOptionsMenuItem( 'Rename' );
		const dialog = page.getByRole( 'dialog', { name: 'Rename' } );
		await dialog.getByRole( 'textbox', { name: 'Name' } ).fill( 'Q & A' );
		const saved = page.waitForResponse(
			( response ) =>
				/\/wp\/v2\/comments(\?|$|\/)/.test( response.url() ) &&
				[ 'POST', 'PUT' ].includes( response.request().method() ) &&
				response.ok()
		);
		await dialog.getByRole( 'button', { name: 'Save' } ).click();
		// The server filtered the note.
		expect(
			( await ( await saved ).json() ).meta._wp_suggestion
		).toContain( 'Q &amp; A' );

		// The marker reaches the collaborator as it was typed.
		await expect
			.poll(
				async () =>
					( await blockName( page2 ) ).suggestion?.after?.metadata
						?.name
			)
			.toBe( 'Q & A' );

		const allNotes = page2
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'All notes', exact: true } );
		if ( ( await allNotes.getAttribute( 'aria-expanded' ) ) === 'false' ) {
			await allNotes.click();
		}
		await page2
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'button', { name: 'Accept suggestion' } )
			.click();
		await expect(
			page2
				.locator( '.components-snackbar-list' )
				.getByText( 'Suggestion accepted.' )
		).toBeVisible();

		for ( const peer of [ page2, page ] ) {
			await expect
				.poll( async () => {
					const { name, suggestion } = await blockName( peer );
					return { name, suggestion };
				} )
				.toEqual( { name: 'Q & A', suggestion: undefined } );
		}
	} );
} );
