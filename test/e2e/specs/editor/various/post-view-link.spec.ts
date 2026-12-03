import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Post view link (@firefox, @webkit)', () => {
	let postId: number;

	test.beforeAll( async ( { requestUtils } ) => {
		const post = await requestUtils.createPost( {
			title: 'Named window',
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );
		postId = post.id;
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllPosts();
	} );

	// See https://github.com/WordPress/gutenberg/issues/28479.
	test( 'reuses one tab for the post, and leaves it no opener', async ( {
		admin,
		page,
	} ) => {
		await admin.editPost( postId );

		const viewLink = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'link', { name: 'View post' } );

		const [ viewTab ] = await Promise.all( [
			page.context().waitForEvent( 'page' ),
			viewLink.click(),
		] );
		await viewTab.waitForLoadState();

		expect( await viewTab.evaluate( () => window.opener === null ) ).toBe(
			true
		);

		// Waiting for this navigation fails if another tab opened instead.
		await Promise.all( [
			viewTab.waitForEvent( 'domcontentloaded' ),
			viewLink.click(),
		] );
		expect( page.context().pages() ).toHaveLength( 2 );
	} );
} );
