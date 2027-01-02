import type { Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Admin, RequestUtils } from '@wordpress/e2e-test-utils-playwright';
import { openPostSummary } from './post-summary/utils';

const test = base.extend< { switchToDraftUtils: SwitchToDraftUtils } >( {
	switchToDraftUtils: async ( { page, admin, requestUtils }, use ) => {
		await use( new SwitchToDraftUtils( { page, admin, requestUtils } ) );
	},
} );

test.beforeAll( async ( { requestUtils } ) => {
	await Promise.all( [
		requestUtils.deleteAllPosts(),
		requestUtils.deleteAllPages(),
	] );
} );

test.afterAll( async ( { requestUtils } ) => {
	await Promise.all( [
		requestUtils.deleteAllPosts(),
		requestUtils.deleteAllPages(),
	] );
} );

test.describe( 'Clicking "Switch to draft" on a published/scheduled post/page', () => {
	[ 'schedule', 'publish' ].forEach( ( postStatus ) => {
		( [ 'large', 'small' ] as const ).forEach( ( viewport ) => {
			( [ 'post', 'page' ] as const ).forEach( ( postType ) => {
				test( `should switch a ${ postStatus }-ed ${ postType } to draft in a ${ viewport } viewport`, async ( {
					page,
					switchToDraftUtils,
					pageUtils,
					editor,
				} ) => {
					await pageUtils.setBrowserViewport( viewport );

					await switchToDraftUtils.createTestPost(
						postType,
						viewport,
						postStatus === 'schedule'
					);

					const summary = await openPostSummary( { editor, page } );
					await summary
						.getByRole( 'button', { name: 'Edit Status' } )
						.click();
					await page.getByRole( 'radio', { name: 'Draft' } ).click();

					if ( viewport === 'small' ) {
						await page
							.getByRole( 'region', { name: 'Editor settings' } )
							.getByRole( 'button', { name: 'Close Settings' } )
							.click();
					}
					await page
						.getByRole( 'region', { name: 'Editor top bar' } )
						.getByRole( 'button', { name: 'Save', exact: true } )
						.click();
					await expect(
						page.getByRole( 'button', {
							name: 'Dismiss this notice',
						} )
					).toHaveText( `${ postType } reverted to draft.`, {
						ignoreCase: true,
					} );

					await expect
						.poll(
							switchToDraftUtils.getPostStatus,
							`should revert a ${ postStatus }-ed ${ postType } to a draft if confirmed`
						)
						.toBe( 'draft' );
				} );
			} );
		} );
	} );
} );

class SwitchToDraftUtils {
	#page: Page;
	#admin: Admin;
	#requestUtils: RequestUtils;

	constructor( {
		page,
		admin,
		requestUtils,
	}: {
		page: Page;
		admin: Admin;
		requestUtils: RequestUtils;
	} ) {
		this.#page = page;
		this.#admin = admin;
		this.#requestUtils = requestUtils;
	}

	/**
	 * Create a test post.
	 *
	 * @param postType    The post type.
	 * @param viewport    The viewport.
	 * @param isScheduled Whether the post is scheduled.
	 */
	createTestPost = async (
		postType: 'post' | 'page',
		viewport: 'large' | 'small',
		isScheduled = false
	) => {
		const payload: {
			title: string;
			status: 'publish';
			content: string;
			date_gmt?: string;
		} = {
			title: `Switch scheduled ${ postType } to draft`,
			status: 'publish',
			content: `<!-- wp:paragraph -->
<p>This will be a scheduled ${ postType } edited in a ${ viewport } viewport</p>
<!-- /wp:paragraph -->`,
		};

		if ( isScheduled ) {
			const scheduledDate = new Date();
			scheduledDate.setMonth( scheduledDate.getMonth() + 1 );
			payload.date_gmt = scheduledDate.toISOString();
		}

		let id;
		if ( postType === 'post' ) {
			const post = await this.#requestUtils.createPost( payload );
			id = post.id;
		} else {
			const page = await this.#requestUtils.createPage( payload );
			id = page.id;
		}

		await this.#admin.editPost( id );
	};

	getPostStatus = async () => {
		return this.#page.evaluate( () =>
			window.wp.data
				.select( 'core/editor' )
				.getEditedPostAttribute( 'status' )
		);
	};
}
