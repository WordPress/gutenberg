import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FeaturedImageView from '../post_type_supports/featured_media/view';

function getItem( altText?: string ) {
	return {
		id: 1,
		type: 'page',
		title: { rendered: 'About us' },
		featured_media: 2,
		_embedded: {
			'wp:featuredmedia': [
				{ source_url: 'image.png', alt_text: altText },
			],
		},
	};
}

describe( 'FeaturedImageView', () => {
	it( 'describes the image with its alternative text', () => {
		render( <FeaturedImageView item={ getItem( 'A farmer boy' ) } /> );

		expect(
			screen.getByRole( 'img', { name: 'A farmer boy' } )
		).toBeInTheDocument();
	} );

	it.each( [ '', undefined ] )(
		'names an image without alternative text after the post (%s)',
		( altText ) => {
			render( <FeaturedImageView item={ getItem( altText ) } /> );

			expect(
				screen.getByRole( 'img', {
					name: 'Featured image for About us',
				} )
			).toBeInTheDocument();
		}
	);
} );
