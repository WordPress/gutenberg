import { describe, expect, it } from 'vitest';
import { getDefaultColors } from '../utils';

describe( 'getDefaultColors', () => {
	it( 'returns the darkest and brightest palette colors', () => {
		expect(
			getDefaultColors( [
				{ color: '#ffffff', name: 'Base', slug: 'base' },
				{ color: '#111111', name: 'Contrast', slug: 'contrast' },
				{ color: '#ff0000', name: 'Accent', slug: 'accent' },
			] )
		).toEqual( [ '#111111', '#ffffff' ] );
	} );

	it( 'skips colors it cannot parse', () => {
		expect(
			getDefaultColors( [
				{ color: '#fbfaf3', name: 'Base', slug: 'base' },
				{ color: '#111111', name: 'Contrast', slug: 'contrast' },
				{
					color: 'color-mix(in srgb, currentColor 20%, transparent)',
					name: 'Accent 6',
					slug: 'accent-6',
				},
			] )
		).toEqual( [ '#111111', '#fbfaf3' ] );
	} );

	it( 'falls back to black and white when fewer than two colors can be parsed', () => {
		expect(
			getDefaultColors( [
				{ color: '#111111', name: 'Contrast', slug: 'contrast' },
				{ color: 'var(--accent)', name: 'Accent', slug: 'accent' },
			] )
		).toEqual( [ '#000', '#fff' ] );
	} );
} );
