import { dispatch, resolveSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { notFound, redirect } from '@wordpress/route';

async function createAutoDraft( postType: string ) {
	try {
		return await dispatch( coreStore ).saveEntityRecord(
			'postType',
			postType,
			{
				title: 'Auto Draft',
				content: '',
				status: 'auto-draft',
			},
			{ throwOnError: true }
		);
	} catch ( error ) {
		const { code, message } = ( error ?? {} ) as {
			code?: string;
			message?: string;
		};
		dispatch( noticesStore ).createErrorNotice(
			message && code !== 'unknown_error'
				? message
				: __( 'An error occurred while creating the item.' ),
			{ type: 'snackbar' }
		);

		// There is no post to edit, so go back to the list.
		throw redirect( {
			to: '/types/$type/list/$slug',
			params: { type: postType, slug: 'all' },
		} );
	}
}

/**
 * Route configuration for creating a new post.
 */
export const route = {
	beforeLoad: async ( { params }: { params: { type: string } } ) => {
		try {
			const postType = await resolveSelect( coreStore ).getPostType(
				params.type
			);

			if ( ! postType ) {
				throw notFound();
			}
		} catch {
			throw notFound();
		}
	},
	title: async ( { params }: { params: { type: string } } ) => {
		const postType = await resolveSelect( coreStore ).getPostType(
			params.type
		);
		return postType?.labels?.add_new_item || postType?.labels?.add_new;
	},
	async canvas( context: {
		params: {
			type: string;
		};
	} ) {
		const { params } = context;

		const newPost = await createAutoDraft( params.type );

		if ( ! newPost ) {
			throw notFound();
		}

		return {
			postType: params.type,
			postId: String( newPost.id ),
		};
	},
};
