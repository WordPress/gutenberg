import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useImageSizeItems } from '../use-image-size-items';

describe( 'useImageSizeItems', () => {
	const options = [
		{ label: 'Thumbnail', value: 'thumbnail' },
		{ label: 'Large', value: 'large' },
	];

	const getItems = ( items: typeof options, value?: string ) =>
		renderHook( () => useImageSizeItems( items, value ) ).result.current;

	it( 'returns the same options when they include the saved size', () => {
		expect( getItems( options, 'large' ) ).toBe( options );
	} );

	it.each( [ '', undefined ] )(
		'returns the same options when the saved size is %j',
		( value ) => {
			expect( getItems( options, value ) ).toBe( options );
		}
	);

	it( 'returns no options while there are none, such as while the image loads', () => {
		const noOptions: typeof options = [];
		expect( getItems( noOptions, 'large' ) ).toBe( noOptions );
	} );

	it( 'adds a missing saved size as a disabled first item named after the size', () => {
		expect( getItems( options, 'full' ) ).toEqual( [
			{ label: 'Full Size (unavailable)', value: 'full', disabled: true },
			...options,
		] );
	} );

	it( 'uses the slug of a missing saved size that is not registered', () => {
		expect( getItems( options, 'huge' ) ).toEqual( [
			{ label: 'huge (unavailable)', value: 'huge', disabled: true },
			...options,
		] );
	} );
} );
