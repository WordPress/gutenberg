import { describe, expect, it } from 'vitest';
import { getDuotoneFilter } from '../utils/duotone';

describe( 'getDuotoneFilter', () => {
	it( 'maps brightness to two opaque colors in one pass and preserves source alpha', () => {
		const svg = getDuotoneFilter( 'test', [ '#f0f', '#0ff' ] );
		expect( svg ).not.toContain( '<feComponentTransfer' );
		expect( svg ).not.toContain( '<feComposite' );
		expect( svg ).toContain(
			'<feColorMatrix color-interpolation-filters="sRGB"'
		);
		expect( svg ).toContain(
			'values="-0.299 -0.587 -0.114 0 1 0.299 0.587 0.114 0 0 0 0 0 0 1 0 0 0 1 0"'
		);
	} );

	it.each( [
		[ 'translucent', [ '#0000', '#fff' ] ],
		[ 'multi-stop', [ '#000', '#f00', '#fff' ] ],
	] )(
		'keeps the transfer tables and source mask for %s colors',
		( _, colors ) => {
			const svg = getDuotoneFilter( 'test', colors );
			expect( svg ).toContain( '<feComponentTransfer' );
			expect( svg ).toContain( '<feComposite in2="SourceGraphic"' );
		}
	);
} );
