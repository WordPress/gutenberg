import { describe, expect, it } from 'vitest';
import type { Block } from '@wordpress/blocks';
import {
	getImageAttributes,
	isGalleryFlexLayout,
	isImageBlock,
	keepUnchosenBlocks,
} from '../shared';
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

describe( 'keepUnchosenBlocks', () => {
	const block = ( name: string, clientId: string ) =>
		( {
			name,
			clientId,
			attributes: {},
			innerBlocks: [],
		} ) as unknown as Block;
	const image1 = block( 'core/image', 'image-1' );
	const video = block( 'core/video', 'video' );
	const image2 = block( 'core/image', 'image-2' );
	const image3 = block( 'core/image', 'image-3' );
	const ids = ( blocks: Block[] ) => blocks.map( ( b ) => b.clientId );

	it( 'puts a block the media library cannot show back in its place', () => {
		expect(
			ids(
				keepUnchosenBlocks(
					[ image1, image2, image3 ],
					[ image1, video, image2 ],
					isImageBlock
				)
			)
		).toEqual( [ 'image-1', 'video', 'image-2', 'image-3' ] );
	} );

	it( 'puts it after the nearest block before it that is still there, or first', () => {
		expect(
			ids(
				keepUnchosenBlocks(
					[ image2 ],
					[ image1, video, image2 ],
					isImageBlock
				)
			)
		).toEqual( [ 'video', 'image-2' ] );
		expect(
			ids(
				keepUnchosenBlocks(
					[ image2, image1 ],
					[ image1, image3, video ],
					isImageBlock
				)
			)
		).toEqual( [ 'image-2', 'image-1', 'video' ] );
	} );

	it( 'leaves the choice alone when every block can be chosen', () => {
		expect(
			ids(
				keepUnchosenBlocks(
					[ image2 ],
					[ image1, image2 ],
					isImageBlock
				)
			)
		).toEqual( [ 'image-2' ] );
	} );
} );
