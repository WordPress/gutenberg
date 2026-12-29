import { describe, expect, it } from 'vitest';
import { addUnavailableImageSize } from '../add-unavailable-image-size';

describe( 'addUnavailableImageSize', () => {
	const options = [
		{ label: 'Thumbnail', value: 'thumbnail' },
		{ label: 'Large', value: 'large' },
	];

	it( 'returns the same options when they include the saved size', () => {
		expect( addUnavailableImageSize( options, 'large' ) ).toBe( options );
	} );

	it.each( [ '', undefined ] )(
		'returns the same options when the saved size is %j',
		( value ) => {
			expect( addUnavailableImageSize( options, value ) ).toBe( options );
		}
	);

	it( 'returns no options while there are none, such as while the image loads', () => {
		const noOptions: typeof options = [];
		expect( addUnavailableImageSize( noOptions, 'large' ) ).toBe(
			noOptions
		);
	} );

	it( 'adds a missing saved size as a disabled first item', () => {
		expect( addUnavailableImageSize( options, 'full' ) ).toEqual( [
			{ label: 'full (unavailable)', value: 'full', disabled: true },
			...options,
		] );
		expect( options ).toHaveLength( 2 );
	} );
} );
