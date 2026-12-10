import { describe, expect, it } from 'vitest';
import { getDuotoneFilterValue, getSVGFilterMarkup } from '../svg-filters';

describe( 'SVG filters', () => {
	describe( 'getSVGFilterMarkup', () => {
		it( 'builds the filter element with its allowed attributes', () => {
			expect(
				getSVGFilterMarkup(
					{
						name: 'test/blur',
						label: 'Blur',
						primitives: '<feGaussianBlur stdDeviation="4" />',
						attributes: {
							'color-interpolation-filters': 'sRGB',
							x: '"-10%',
							onload: 'alert(1)',
						},
					},
					'my-filter'
				)
			).toBe(
				'<filter id="my-filter" color-interpolation-filters="sRGB" x="&quot;-10%"><feGaussianBlur stdDeviation="4" /></filter>'
			);
		} );
	} );

	describe( 'getDuotoneFilterValue', () => {
		it( 'uses the filter of a Duotone preset', () => {
			expect(
				getDuotoneFilterValue( 'var:preset|duotone|blue-orange', 'id' )
			).toEqual( { value: 'url(#wp-duotone-blue-orange)' } );
			expect(
				getDuotoneFilterValue(
					'var(--wp--preset--duotone--blue-orange)',
					'id'
				)
			).toEqual( { value: 'url(#wp-duotone-blue-orange)' } );
		} );

		it( 'adds a filter for custom colors', () => {
			const { value, svg } = getDuotoneFilterValue(
				[ '#000000', '#ffffff' ],
				'my-duotone'
			);
			expect( value ).toBe( 'url(#my-duotone)' );
			expect( svg ).toContain( 'id="my-duotone"' );
		} );

		it( 'leaves Duotone out for other values', () => {
			expect( getDuotoneFilterValue( 'unset', 'id' ) ).toEqual( {} );
			expect( getDuotoneFilterValue( undefined, 'id' ) ).toEqual( {} );
		} );
	} );
} );
