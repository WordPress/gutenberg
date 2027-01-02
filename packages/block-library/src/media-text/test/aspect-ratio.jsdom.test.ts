import { describe, expect, it } from 'vitest';
import {
	getMediaAspectRatioProps,
	getMediaAspectRatioSupport,
} from '../aspect-ratio';

const original = { dimensions: { aspectRatio: 'auto' } };
const explicit = { dimensions: { aspectRatio: '16/9' } };

describe( 'getMediaAspectRatioProps()', () => {
	it( 'returns the class and style for an explicit ratio', () => {
		expect( getMediaAspectRatioProps( { style: explicit } ) ).toEqual( {
			className: 'has-aspect-ratio',
			style: { aspectRatio: '16/9' },
		} );
	} );

	it( 'returns a numeric ratio as a string', () => {
		// A number would be saved with a `px` unit, which is not a valid ratio.
		expect(
			getMediaAspectRatioProps( {
				style: { dimensions: { aspectRatio: 1.5 } },
			} )
		).toEqual( {
			className: 'has-aspect-ratio',
			style: { aspectRatio: '1.5' },
		} );
	} );

	it( 'adds no inline style for the "Original" ratio', () => {
		expect( getMediaAspectRatioProps( { style: original } ) ).toEqual( {
			className: undefined,
			style: {},
		} );
	} );
} );

describe( 'getMediaAspectRatioSupport()', () => {
	it( 'lets a Global Styles ratio in when no ratio is set', () => {
		expect( getMediaAspectRatioSupport( {} ) ).toEqual( {
			className: 'is-aspect-ratio-aware',
			isAware: true,
			canInherit: true,
		} );
	} );

	it( 'does not inherit over an explicit ratio', () => {
		expect( getMediaAspectRatioSupport( { style: explicit } ) ).toEqual( {
			className: 'is-aspect-ratio-aware',
			isAware: true,
			canInherit: false,
		} );
	} );

	it( 'opts out for the "Original" ratio', () => {
		const optedOut = { className: '', isAware: false, canInherit: false };
		expect( getMediaAspectRatioSupport( { style: original } ) ).toEqual(
			optedOut
		);
		expect(
			getMediaAspectRatioSupport( {
				style: { ...original, '@mobile': original },
			} )
		).toEqual( optedOut );
	} );

	it( 'keeps "Original" apart from a ratio set for one viewport', () => {
		expect(
			getMediaAspectRatioSupport( {
				style: { ...original, '@mobile': explicit },
			} )
		).toEqual( {
			className: 'is-aspect-ratio-aware has-original-aspect-ratio',
			isAware: true,
			canInherit: false,
		} );
	} );
} );
