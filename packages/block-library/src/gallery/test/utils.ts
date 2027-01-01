import { describe, expect, it } from 'vitest';
import { getHrefAndDestination } from '../utils';

describe( 'getHrefAndDestination', () => {
	it( 'links directly to an external image without an attachment ID', () => {
		const url = 'https://example.com/image.jpg';

		expect(
			getHrefAndDestination( undefined, 'media', false, { url } )
		).toMatchObject( { href: url, linkDestination: 'media' } );
	} );

	it( 'does not link to a temporary upload URL', () => {
		const { href } = getHrefAndDestination( undefined, 'media', false, {
			url: 'blob:https://example.com/temporary',
		} );

		expect( href ).toBeUndefined();
	} );

	it( 'does not use a resized image URL for an unresolved attachment', () => {
		const { href } = getHrefAndDestination( undefined, 'media', false, {
			id: 1,
			url: 'https://example.com/image-150x150.jpg',
		} );

		expect( href ).toBeUndefined();
	} );
} );
