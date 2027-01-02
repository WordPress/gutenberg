import { describe, expect, it } from 'vitest';
import { getImageAttributes, isGalleryFlexLayout } from '../shared';
import type { GalleryAttributes } from '../types';

const MEDIA = {
	id: 1,
	caption: { raw: 'Media caption' },
	alt_text: 'Media alt',
};

const GALLERY = {
	linkTo: 'media',
	linkTarget: '_blank',
	sizeSlug: 'medium',
	aspectRatio: '4/3',
} as GalleryAttributes;

describe( 'isGalleryFlexLayout', () => {
	it.each( [
		[ 'missing', undefined ],
		[ 'null', null ],
		[ 'a string', 'grid' ],
		[ 'an array', [ 'grid' ] ],
		[ 'an object without a type', {} ],
		[ 'an object with an empty type', { type: '' } ],
		[ 'an explicit Flex layout', { type: 'flex' } ],
	] )( 'treats %s layout data as Flex', ( label, layout ) => {
		expect( isGalleryFlexLayout( layout ) ).toBe( true );
	} );

	it.each( [
		[ 'Grid', { type: 'grid' } ],
		[ 'another explicit layout type', { type: 'constrained' } ],
	] )( 'does not treat %s as Flex', ( label, layout ) => {
		expect( isGalleryFlexLayout( layout ) ).toBe( false );
	} );
} );

describe( 'getImageAttributes', () => {
	it( 'links an external image added to a gallery with media links', () => {
		const url = 'https://example.com/image.jpg';

		expect(
			getImageAttributes( GALLERY, { url, caption: '' } )
		).toMatchObject( {
			href: url,
			linkDestination: 'media',
			linkTarget: '_blank',
		} );
	} );

	it( 'waits for the attachment before applying the gallery settings', () => {
		expect(
			getImageAttributes( GALLERY, {
				id: 1,
				url: 'https://example.com/image-150x150.jpg',
				caption: '',
			} )
		).toBeUndefined();
	} );

	it( 'leaves an external image with a custom link alone', () => {
		expect(
			getImageAttributes( GALLERY, {
				url: 'https://example.com/image.jpg',
				href: 'https://example.com/page',
				linkDestination: 'custom',
				caption: '',
			} )
		).toBeUndefined();
	} );

	it( 'applies the gallery settings to an added image', () => {
		expect(
			getImageAttributes( GALLERY, { id: 1, caption: '' }, MEDIA )
		).toMatchObject( {
			linkTarget: '_blank',
			sizeSlug: 'medium',
			caption: 'Media caption',
			alt: 'Media alt',
			aspectRatio: '4/3',
			scale: 'cover',
		} );
	} );

	it( 'keeps the link target, caption and alt of an image transformed into the gallery', () => {
		expect(
			getImageAttributes(
				GALLERY,
				{
					id: 1,
					caption: 'Own caption',
					alt: 'Own alt',
					className: 'is-style-rounded',
					rel: 'nofollow',
				},
				MEDIA
			)
		).toMatchObject( {
			linkTarget: undefined,
			rel: 'nofollow',
			className: 'is-style-rounded',
			caption: 'Own caption',
			alt: 'Own alt',
		} );
	} );
} );
