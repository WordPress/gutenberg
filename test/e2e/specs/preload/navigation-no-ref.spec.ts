import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import { recordRequests, waitForRequestsToSettle } from './record-requests';

/*
 * A Navigation block with no `ref` has no entity ID until the fallback
 * resolves. Reading a menu property during that window asks the
 * `getEntityRecord` resolver for an empty key, which it turns into a request
 * for the whole `wp_navigation` collection. The response is never used.
 */
const UNKEYED_COLLECTION_REQUEST = 'GET /wp/v2/navigation?context=edit';

test.describe( 'Navigation block with no ref', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.resetPreferences();
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllPages();
		// The navigation fallback builds a menu out of published pages.
		await requestUtils.createPage( {
			title: 'Sample page',
			status: 'publish',
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
		await requestUtils.deleteAllPages();
	} );

	test( 'should not request the whole wp_navigation collection', async ( {
		page,
		admin,
		requestUtils,
	} ) => {
		const draft = await requestUtils.createPage( {
			title: 'Navigation block with no ref',
			content: '<!-- wp:navigation /-->',
			status: 'draft',
		} );

		const { requests, stop } = recordRequests( page );

		await admin.editPost( draft.id );
		await page
			.frameLocator( 'iframe[name="editor-canvas"]' )
			.getByRole( 'document', { name: 'Block: Navigation' } )
			.waitFor();
		// This spec is testing network behaviour, so waiting for the REST
		// traffic to go quiet is the right signal rather than a UI marker.
		await waitForRequestsToSettle( requests );
		stop();

		expect(
			requests.filter(
				( request: string ) => request === UNKEYED_COLLECTION_REQUEST
			)
		).toEqual( [] );
	} );
} );
