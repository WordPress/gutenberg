import { describe, expect, it } from 'vitest';
import {
	getMediaAspectRatioProps,
	isMediaAspectRatioAware,
} from '../aspect-ratio';
import type { MediaTextAttributes } from '../types';

function getAttributes(
	style?: MediaTextAttributes[ 'style' ],
	isAspectRatioAware = true
) {
	return { style, isAspectRatioAware } as MediaTextAttributes;
}

const original = { dimensions: { aspectRatio: 'auto' } };
const explicit = { dimensions: { aspectRatio: '16/9' } };

describe( 'getMediaAspectRatioProps()', () => {
	it( 'returns the class and style for an explicit ratio', () => {
		expect( getMediaAspectRatioProps( getAttributes( explicit ) ) ).toEqual(
			{
				className: 'has-aspect-ratio',
				style: { aspectRatio: '16/9' },
			}
		);
	} );

	it( 'adds no inline style for the "Original" ratio', () => {
		expect( getMediaAspectRatioProps( getAttributes( original ) ) ).toEqual(
			{
				className: undefined,
				style: {},
			}
		);
	} );
} );

describe( 'isMediaAspectRatioAware()', () => {
	it( 'follows the attribute when no ratio is set', () => {
		expect( isMediaAspectRatioAware( getAttributes() ) ).toBe( true );
		expect(
			isMediaAspectRatioAware( getAttributes( undefined, false ) )
		).toBe( false );
	} );

	it( 'is true for an explicit ratio, including on a legacy block', () => {
		expect(
			isMediaAspectRatioAware( getAttributes( explicit, false ) )
		).toBe( true );
	} );

	it( 'is false for the "Original" ratio', () => {
		expect( isMediaAspectRatioAware( getAttributes( original ) ) ).toBe(
			false
		);
	} );

	it( 'is true when a viewport state sets a ratio', () => {
		expect(
			isMediaAspectRatioAware(
				getAttributes( { ...original, '@mobile': explicit } )
			)
		).toBe( true );
		expect(
			isMediaAspectRatioAware(
				getAttributes( { '@mobile': explicit }, false )
			)
		).toBe( true );
	} );

	it( 'is false when a viewport state also uses the "Original" ratio', () => {
		expect(
			isMediaAspectRatioAware(
				getAttributes( { ...original, '@mobile': original } )
			)
		).toBe( false );
	} );
} );
