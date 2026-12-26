import { describe, expect, it, vi } from 'vitest';
import { store as coreStore } from '@wordpress/core-data';
import type { SelectFunction } from '@wordpress/data';
import getUploadScope from '../upload-scope';

function createSelect(
	user: { id?: number },
	postId: number | null = 5,
	{ isPreviewMode = false, getCurrentUser = () => user } = {}
) {
	return ( ( store: unknown ) =>
		store === coreStore
			? {
					getCurrentUser,
					getEntityRecord: () => ( { home: 'https://example.org' } ),
				}
			: {
					getCurrentPostType: () => 'post',
					getCurrentPostId: () => postId,
					getEditorSettings: () => ( { isPreviewMode } ),
				} ) as unknown as SelectFunction;
}

describe( 'getUploadScope', () => {
	it( 'differs between users', () => {
		expect( getUploadScope( createSelect( { id: 1 } ) ) ).not.toBe(
			getUploadScope( createSelect( { id: 2 } ) )
		);
	} );

	it( 'is unknown until the user has loaded', () => {
		expect( getUploadScope( createSelect( {} ) ) ).toBeUndefined();
	} );

	it( 'is unknown until the post is known', () => {
		expect(
			getUploadScope( createSelect( { id: 1 }, null ) )
		).toBeUndefined();
	} );

	it( 'does not request the user before the post is known', () => {
		const getCurrentUser = vi.fn( () => ( { id: 1 } ) );
		getUploadScope( createSelect( {}, null, { getCurrentUser } ) );
		expect( getCurrentUser ).not.toHaveBeenCalled();
	} );

	it( 'does not request the user in a preview', () => {
		const getCurrentUser = vi.fn( () => ( { id: 1 } ) );
		expect(
			getUploadScope(
				createSelect( {}, 5, { getCurrentUser, isPreviewMode: true } )
			)
		).toBeUndefined();
		expect( getCurrentUser ).not.toHaveBeenCalled();
	} );
} );
