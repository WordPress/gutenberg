import { describe, expect, it, vi } from 'vitest';
import transforms from '../transforms';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// Return plain objects so the transforms can be tested without
	// registering the blocks.
	createBlock: vi.fn(
		(
			name: string,
			attributes: Record< string, unknown > = {},
			innerBlocks: unknown[] = []
		) => ( { name, attributes, innerBlocks } )
	) as unknown as typeof import( '@wordpress/blocks' ).createBlock,
} ) );

type Transform = {
	type: string;
	blocks?: string[];
	transform: ( attributes: Record< string, unknown > ) => {
		name: string;
		attributes: Record< string, unknown >;
	};
};

const findImageTransform = ( direction: 'from' | 'to' ) =>
	( transforms as unknown as Record< string, Transform[] > )[
		direction
	].find(
		( { type, blocks } ) =>
			type === 'block' && blocks?.includes( 'core/image' )
	)!;

const link = {
	href: 'https://example.com',
	linkTarget: '_blank',
	rel: 'noreferrer noopener nofollow',
	linkClass: 'custom-link',
	linkDestination: 'custom',
};

describe( 'Media & Text transforms', () => {
	it( 'keeps the image link when transforming from an Image', () => {
		const block = findImageTransform( 'from' ).transform( {
			url: 'https://example.com/image.jpg',
			alt: 'Mont Blanc',
			id: 1,
			...link,
		} );

		expect( block.name ).toBe( 'core/media-text' );
		expect( block.attributes ).toMatchObject( {
			mediaUrl: 'https://example.com/image.jpg',
			mediaAlt: 'Mont Blanc',
			mediaId: 1,
			mediaType: 'image',
			...link,
		} );
	} );

	it( 'keeps the image link when transforming to an Image', () => {
		const block = findImageTransform( 'to' ).transform( {
			mediaUrl: 'https://example.com/image.jpg',
			mediaAlt: 'Mont Blanc',
			mediaId: 1,
			mediaType: 'image',
			...link,
		} );

		expect( block.name ).toBe( 'core/image' );
		expect( block.attributes ).toMatchObject( {
			url: 'https://example.com/image.jpg',
			alt: 'Mont Blanc',
			id: 1,
			...link,
		} );
	} );

	it.each( [ 'from', 'to' ] as const )(
		'does not add link attributes to an unlinked image (%s)',
		( direction ) => {
			const { attributes } = findImageTransform( direction ).transform(
				direction === 'from'
					? { url: 'https://example.com/image.jpg' }
					: {
							mediaUrl: 'https://example.com/image.jpg',
							mediaType: 'image',
						}
			);

			for ( const key of Object.keys( link ) ) {
				expect( attributes[ key ] ).toBeUndefined();
			}
		}
	);
} );
