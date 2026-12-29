import { describe, expect, it } from 'vitest';
import { hasImageOnlySettings } from '../motion-companion';
import type { ImageAttributes } from '../../image/types';

describe( 'hasImageOnlySettings', () => {
	it( 'is false for an image as it was uploaded', () => {
		expect(
			hasImageOnlySettings( {
				id: 1,
				url: 'https://example.com/photo.jpg',
				alt: '',
				isDecorative: false,
				sizeSlug: 'large',
				linkDestination: 'none',
			} )
		).toBe( false );
	} );

	it( 'is false for settings the Video block receives', () => {
		expect(
			hasImageOnlySettings( {
				align: 'wide',
				anchor: 'photo',
				className: 'is-style-rounded',
				caption: 'At the beach',
				style: { spacing: { margin: '1rem' } },
			} )
		).toBe( false );
	} );

	it( 'is false for a link the site adds to every image', () => {
		expect(
			hasImageOnlySettings( {
				href: 'https://example.com/photo.jpg',
				linkDestination: 'media',
			} )
		).toBe( false );
	} );

	const imageOnlySettings: Partial< ImageAttributes >[] = [
		{ alt: 'A dog in the snow' },
		{ isDecorative: true },
		{ href: 'https://example.com/', linkDestination: 'custom' },
		{ lightbox: { enabled: true } },
		{ aspectRatio: '1', scale: 'cover' },
		{ width: '300px' },
		{ borderColor: 'accent' },
		{ style: { border: { width: '2px' } } },
		{ style: { color: { duotone: 'var:preset|duotone|dark' } } },
		{ metadata: { bindings: { alt: { source: 'core/post-meta' } } } },
	];
	it.each( imageOnlySettings.map( ( attributes ) => ( { attributes } ) ) )(
		'is true for $attributes',
		( { attributes } ) => {
			expect( hasImageOnlySettings( attributes ) ).toBe( true );
		}
	);
} );
