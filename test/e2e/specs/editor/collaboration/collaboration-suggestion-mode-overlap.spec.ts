/**
 * Suggestion mode with real-time collaboration peers (#73411): two people
 * suggest deleting overlapping words at the same time. Both deletions land
 * on the shared words, the text stays intact, and the peers settle on one
 * value.
 */
import type { Page } from '@playwright/test';
import type { RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import { test, expect } from './fixtures';
import { SECOND_USER } from './fixtures/collaboration-utils';
import type CollaborationUtils from './fixtures/collaboration-utils';

const SUGGESTION_EXPERIMENT = 'gutenberg-suggestion-mode';
const TEXT = 'The quick brown fox jumps.';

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

/**
 * Select `[ start, end )` of the first paragraph with the keyboard.
 *
 * @param page  Page.
 * @param start Selection start.
 * @param end   Selection end.
 */
async function selectRange( page: Page, start: number, end: number ) {
	await page
		.frameLocator( 'iframe[name="editor-canvas"]' )
		.getByRole( 'document', { name: 'Block: Paragraph' } )
		.click();
	await page.keyboard.press( 'Home' );
	for ( let i = 0; i < start; i++ ) {
		await page.keyboard.press( 'ArrowRight' );
	}
	for ( let i = start; i < end; i++ ) {
		await page.keyboard.press( 'Shift+ArrowRight' );
	}
}

/**
 * The first paragraph's deletion ids per character, and its text.
 *
 * @param page Page.
 */
function readParagraph( page: Page ) {
	return page.evaluate( () => {
		const { data } = ( window as any ).wp;
		const [ block ] = data.select( 'core/block-editor' ).getBlocks();
		const value = block.attributes.content;
		return {
			text: value.text as string,
			html: value.toHTMLString() as string,
			deletions: Array.from( value.formats as any[], ( stack ) =>
				( stack ?? [] )
					.filter(
						( format: any ) => format.type === 'core/suggestion-del'
					)
					.map(
						( format: any ) =>
							format.attributes[ 'data-suggestion-id' ]
					)
					.sort()
					.join()
			) as string[],
		};
	} );
}

/**
 * The id of the note each user saved on a post.
 *
 * @param requestUtils Request utils.
 * @param postId       Post id.
 * @return Note ids by author id.
 */
async function getNoteIdsByAuthor(
	requestUtils: RequestUtils,
	postId: number
) {
	const notes = await requestUtils.rest< { id: number; author: number }[] >( {
		path: '/wp/v2/comments',
		params: { post: postId, type: 'note', status: 'all', per_page: 100 },
	} );
	expect( notes ).toHaveLength( 2 );
	return new Map(
		notes.map( ( { author, id } ) => [ author, String( id ) ] )
	);
}

const getUserId = ( page: Page ): Promise< number > =>
	page.evaluate(
		() => ( window as any ).wp.data.select( 'core' ).getCurrentUser().id
	);

/**
 * Has the first two users delete "quick brown" and "brown fox" at once, and
 * checks what every open session ends up with.
 *
 * @param collaborationUtils Collaboration utils.
 * @param requestUtils       Request utils.
 * @param postId             Post id.
 */
async function deleteOverlappingWords(
	collaborationUtils: CollaborationUtils,
	requestUtils: RequestUtils,
	postId: number
) {
	const pages = collaborationUtils.allPages;
	const [ page, page2 ] = pages;
	await switchIntent( page, 'Suggesting' );
	await switchIntent( page2, 'Suggesting' );

	// "quick brown" and "brown fox", sharing "brown".
	await selectRange( page, 4, 15 );
	await selectRange( page2, 10, 19 );
	await Promise.all( [
		page.keyboard.press( 'Delete' ),
		page2.keyboard.press( 'Delete' ),
	] );

	// Both deletions arrive on every peer.
	for ( const peer of pages ) {
		await expect
			.poll(
				async () =>
					new Set(
						( await readParagraph( peer ) ).deletions
							.join()
							.split( ',' )
							.filter( Boolean )
					).size,
				{ timeout: 20_000 }
			)
			.toBe( 2 );
	}
	await collaborationUtils.waitForConvergence();

	const [ one, ...others ] = await Promise.all( pages.map( readParagraph ) );
	for ( const other of others ) {
		expect( other.html ).toBe( one.html );
	}
	expect( one.text ).toBe( TEXT );
	// "brown", which both selected, carries both deletions, and every other
	// selected character only the deletion of the user that selected it.
	const noteIds = await getNoteIdsByAuthor( requestUtils, postId );
	const quick = noteIds.get( await getUserId( page ) );
	const fox = noteIds.get( await getUserId( page2 ) );
	expect( one.deletions ).toEqual( [
		...Array( 4 ).fill( '' ),
		...Array( 6 ).fill( quick ),
		...Array( 5 ).fill( [ quick, fox ].sort().join() ),
		...Array( 4 ).fill( fox ),
		...Array( 7 ).fill( '' ),
	] );
}

test.describe( 'Suggestion mode overlaps with real-time collaboration', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await setSuggestionExperiment( requestUtils, true );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await setSuggestionExperiment( requestUtils, false );
	} );

	test( 'two peers suggest deleting overlapping words at the same time', async ( {
		collaborationUtils,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Concurrent overlapping deletions',
			content: `<!-- wp:paragraph --><p>${ TEXT }</p><!-- /wp:paragraph -->`,
			status: 'draft',
			date_gmt: new Date().toISOString(),
		} );
		await collaborationUtils.openCollaborativeSession( post.id );
		await deleteOverlappingWords(
			collaborationUtils,
			requestUtils,
			post.id
		);
	} );

	test( 'the overlap settles when one of the two has the post open in a second tab', async ( {
		collaborationUtils,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Concurrent overlapping deletions in three tabs',
			content: `<!-- wp:paragraph --><p>${ TEXT }</p><!-- /wp:paragraph -->`,
			status: 'draft',
			date_gmt: new Date().toISOString(),
		} );
		await collaborationUtils.openCollaborativeSession( post.id );
		await collaborationUtils.joinUser( post.id, SECOND_USER );
		await collaborationUtils.waitForMutualDiscovery();
		await deleteOverlappingWords(
			collaborationUtils,
			requestUtils,
			post.id
		);
	} );
} );
