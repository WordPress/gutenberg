import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDispatch } from '@wordpress/data';
import type { Block } from '@wordpress/blocks';
import useApplyGallerySettings from '../use-apply-gallery-settings';
import { getImageAttributes } from '../shared';
import type { GalleryAttributes, GalleryMedia } from '../types';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useDispatch: vi.fn(),
} ) );

const MEDIA: GalleryMedia = {
	id: 1,
	source_url: 'https://example.com/image.jpg',
	caption: { raw: '' },
	alt_text: 'Alt',
};

function createImage( attributes: Record< string, unknown > ) {
	return {
		clientId: 'image-1',
		name: 'core/image',
		attributes: { caption: '', ...attributes },
		innerBlocks: [],
	} as unknown as Block;
}

describe( 'useApplyGallerySettings', () => {
	const updateBlockAttributes = vi.fn();

	beforeEach( () => {
		updateBlockAttributes.mockClear();
		vi.mocked( useDispatch ).mockReturnValue( {
			__unstableMarkNextChangeAsNotPersistent: vi.fn(),
			updateBlockAttributes,
		} as never );
	} );

	function applyTo( gallery: Partial< GalleryAttributes >, image: Block ) {
		renderHook( () =>
			useApplyGallerySettings(
				[ image ],
				new Map( [ [ MEDIA.id, MEDIA ] ] ),
				( imageAttributes ) =>
					getImageAttributes(
						gallery as GalleryAttributes,
						imageAttributes,
						MEDIA
					)
			)
		);
		return updateBlockAttributes.mock.calls[ 0 ]?.[ 1 ][ image.clientId ];
	}

	it( 'keeps the lightbox of an external image that gets its attachment in a lightbox gallery', () => {
		// The gallery set the `none` destination next to the lightbox when
		// it was set to "Enlarge on click"; an upload then gives the image
		// its `id`.
		const attributes = applyTo(
			{ linkTo: 'lightbox', sizeSlug: 'large' },
			createImage( {
				id: 1,
				url: 'https://example.com/image.jpg',
				linkDestination: 'none',
				lightbox: { enabled: true },
			} )
		);

		expect( attributes ).toMatchObject( {
			id: 1,
			linkDestination: 'none',
			lightbox: { enabled: true },
		} );
	} );

	it( 'does not enable the lightbox in a gallery that links to the media file', () => {
		const attributes = applyTo(
			{ linkTo: 'media', sizeSlug: 'large' },
			createImage( { id: 1, url: 'https://example.com/image.jpg' } )
		);

		expect( attributes ).toMatchObject( {
			linkDestination: 'media',
			lightbox: undefined,
		} );
	} );
} );
