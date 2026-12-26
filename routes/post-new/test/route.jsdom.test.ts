import { beforeEach, describe, expect, it, vi } from 'vitest';
import { route } from '../route';

const { saveEntityRecord, createErrorNotice, getPostType } = vi.hoisted(
	() => ( {
		saveEntityRecord: vi.fn(),
		createErrorNotice: vi.fn(),
		getPostType: vi.fn(),
	} )
);

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	dispatch: ( () => ( { saveEntityRecord, createErrorNotice } ) ) as any,
	resolveSelect: ( () => ( { getPostType } ) ) as any,
} ) );

const openNewPage = () => route.canvas( { params: { type: 'page' } } );

describe( 'post-new route', () => {
	beforeEach( () => {
		saveEntityRecord.mockReset();
		createErrorNotice.mockReset();
		getPostType.mockReset();
	} );

	it( 'opens the new post in the canvas', async () => {
		saveEntityRecord.mockResolvedValue( { id: 12 } );

		expect( await openNewPage() ).toEqual( {
			postType: 'page',
			postId: '12',
		} );
		expect( createErrorNotice ).not.toHaveBeenCalled();
	} );

	it( 'shows why the post could not be created and goes back to the list', async () => {
		// A REST error is a plain object, not an `Error`.
		saveEntityRecord.mockRejectedValue( {
			code: 'rest_cannot_create',
			message: 'Sorry, you are not allowed to create posts as this user.',
		} );

		await expect( openNewPage() ).rejects.toMatchObject( {
			options: {
				to: '/types/$type/list/$slug',
				params: { type: 'page', slug: 'all' },
			},
		} );
		expect( createErrorNotice ).toHaveBeenCalledWith(
			'Sorry, you are not allowed to create posts as this user.',
			{ type: 'snackbar' }
		);
	} );

	it( 'shows a generic message when the failure has none', async () => {
		saveEntityRecord.mockRejectedValue( undefined );

		await expect( openNewPage() ).rejects.toMatchObject( {
			options: { to: '/types/$type/list/$slug' },
		} );
		expect( createErrorNotice ).toHaveBeenCalledWith(
			'An error occurred while creating the item.',
			{ type: 'snackbar' }
		);
	} );

	it( 'is not found for a post type that does not exist', async () => {
		getPostType.mockRejectedValue( { status: 404 } );

		await expect(
			route.beforeLoad( { params: { type: 'nope' } } )
		).rejects.toMatchObject( { isNotFound: true } );
	} );
} );
