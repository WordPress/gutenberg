import { describe, expect, it } from 'vitest';
import { store as coreStore } from '@wordpress/core-data';
import type { SelectFunction } from '@wordpress/data';
import getUploadScope from '../upload-scope';

function createSelect( user: { id?: number }, postId: number | null = 5 ) {
	return ( ( store: unknown ) =>
		store === coreStore
			? {
					getCurrentUser: () => user,
					getEntityRecord: () => ( { home: 'https://example.org' } ),
				}
			: {
					getCurrentPostType: () => 'post',
					getCurrentPostId: () => postId,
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
} );
