import path from 'path';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const IMAGE = path.join(
	__dirname,
	'../../assets/10x10_e2e_test_image_z9T8jK.png'
);

test.describe( 'Dropping files outside of a drop zone', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyfive' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.activateTheme( 'twentytwentyone' ),
			requestUtils.deleteAllMedia(),
			requestUtils.deleteAllPages(),
		] );
	} );

	test( 'inserts an image in the content of a page, not in its template', async ( {
		admin,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		const { id } = await requestUtils.createPage( {
			title: 'Dropped files',
			content: '<!-- wp:paragraph --><p>First</p><!-- /wp:paragraph -->',
			status: 'publish',
		} );
		await admin.visitSiteEditor( {
			postId: id,
			postType: 'page',
			canvas: 'edit',
		} );

		const { dragOver, drop } = await pageUtils.dragFiles( IMAGE );
		await dragOver(
			page.getByRole( 'region', { name: 'Editor top bar' } )
		);
		await drop();
		await page
			.getByRole( 'dialog', {
				name: 'Where do you want to insert the image?',
			} )
			.getByRole( 'button', { name: 'End of the page' } )
			.click();

		await expect
			.poll( () =>
				page.evaluate( () =>
					window.wp.data
						.select( 'core/editor' )
						.getEditedPostContent()
				)
			)
			.toMatch( /First[^]*<!-- wp:image {"id":\d+/ );
	} );
} );
