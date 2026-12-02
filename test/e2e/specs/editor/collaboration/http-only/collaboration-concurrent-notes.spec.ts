import type { Route } from '@playwright/test';
import { test, expect } from '../fixtures';

/**
 * Regression test for https://github.com/WordPress/gutenberg/issues/74751.
 *
 * When two collaborators attach a note to the same block at the same moment,
 * one write of the block `metadata` attribute replaces the other in the CRDT
 * document. Unless the note ids are declared as a list of unique items, and
 * so stored with one key per note, the replaced note id is lost. That note
 * then appears as attached to a deleted block ("Original block deleted") for
 * its author and is invisible to everyone else.
 *
 * The test forces true concurrency by holding all wp-sync requests on both
 * pages while each user adds a note, then releasing them so the concurrent
 * updates merge. It lives in `http-only/` because pausing replication via
 * request interception only works with the HTTP polling provider.
 */
test.describe( 'Collaboration - concurrent notes on the same block', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
	} );

	test( 'notes added by two users at the same moment both survive', async ( {
		collaborationUtils,
		requestUtils,
		editor,
		page,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Concurrent Notes Test',
			status: 'draft',
			content:
				'<!-- wp:paragraph --><p>Shared note target</p><!-- /wp:paragraph -->',
			date_gmt: new Date().toISOString(),
		} );
		await collaborationUtils.openCollaborativeSession( post.id );

		const { page2, editor2 } = collaborationUtils;

		// Both users select the same paragraph block.
		for ( const [ pg, ed ] of [
			[ page, editor ],
			[ page2, editor2 ],
		] as const ) {
			await ed.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Shared note target' } )
				.click();
			await expect(
				pg.getByRole( 'toolbar', { name: 'Block tools' } )
			).toBeVisible();
		}

		// Pause replication: hold every wp-sync request on both pages so
		// neither user's changes reach the other until both notes exist.
		const heldRoutes: Route[] = [];
		const holdSync = async ( route: Route ) => {
			heldRoutes.push( route );
		};
		const isSyncRequest = ( url: URL ) => url.href.includes( 'wp-sync' );
		await page.route( isSyncRequest, holdSync );
		await page2.route( isSyncRequest, holdSync );

		// User A adds a note to the block.
		await editor.clickBlockOptionsMenuItem( 'Add note' );
		await page
			.getByRole( 'textbox', { name: 'New note', exact: true } )
			.fill( 'Concurrent note from User A' );
		await page
			.getByRole( 'button', { name: 'Add note', exact: true } )
			.click();
		await expect(
			page.getByRole( 'treeitem', {
				name: 'Note: Concurrent note from User A',
			} )
		).toBeVisible();

		// User B adds a note to the same block, unaware of User A's note.
		await editor2.clickBlockOptionsMenuItem( 'Add note' );
		await page2
			.getByRole( 'textbox', { name: 'New note', exact: true } )
			.fill( 'Concurrent note from User B' );
		await page2
			.getByRole( 'button', { name: 'Add note', exact: true } )
			.click();
		await expect(
			page2.getByRole( 'treeitem', {
				name: 'Note: Concurrent note from User B',
			} )
		).toBeVisible();

		// Resume replication and release the held requests.
		await page.unroute( isSyncRequest, holdSync );
		await page2.unroute( isSyncRequest, holdSync );
		for ( const route of heldRoutes ) {
			// A held request may have been aborted in the meantime.
			await route.continue().catch( () => {} );
		}

		// Let the concurrent updates converge on both pages.
		await collaborationUtils.waitForSyncCycle( page );
		await collaborationUtils.waitForSyncCycle( page2 );

		// The block should reference both notes on both pages.
		for ( const ed of [ editor, editor2 ] ) {
			await expect
				.poll( () => ed.getBlocks(), { timeout: 15000 } )
				.toMatchObject( [
					{
						attributes: {
							metadata: {
								noteId: [
									expect.any( Number ),
									expect.any( Number ),
								],
							},
						},
					},
				] );
		}

		// Both note threads are visible to both users, and neither note is
		// orphaned ("Original block deleted").
		for ( const pg of [ page, page2 ] ) {
			const toggleButton = pg
				.getByRole( 'region', { name: 'Editor top bar' } )
				// Not `exact`: the name gains ", new activity" with unseen notes.
				.getByRole( 'button', { name: 'All notes' } );
			await expect( toggleButton ).toBeVisible( { timeout: 10000 } );
			if (
				( await toggleButton.getAttribute( 'aria-expanded' ) ) ===
				'false'
			) {
				await toggleButton.click();
			}

			const allNotes = pg.getByRole( 'tree', { name: 'All notes' } );
			await expect(
				allNotes.getByRole( 'treeitem', {
					name: 'Note: Concurrent note from User A',
				} )
			).toBeVisible( { timeout: 10000 } );
			await expect(
				allNotes.getByRole( 'treeitem', {
					name: 'Note: Concurrent note from User B',
				} )
			).toBeVisible( { timeout: 10000 } );
			await expect(
				pg.getByText( 'Original block deleted' )
			).toBeHidden();
		}
	} );
} );
