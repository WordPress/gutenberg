import { afterEach, describe, expect, it } from 'vitest';
import { resetLocaleData, setLocaleData } from '@wordpress/i18n';
import { getAverageReadingRate } from '../post_type_supports/post_content_info/reading-rate';

const translate = ( rate: string ) =>
	setLocaleData( {
		'Average reading rate per minute\u0004189': [ rate ],
	} );

describe( 'getAverageReadingRate', () => {
	afterEach( () => {
		resetLocaleData();
	} );

	it( 'returns the default rate when there is no translation', () => {
		expect( getAverageReadingRate() ).toBe( 189 );
	} );

	it( 'returns the translated rate', () => {
		translate( '300' );
		expect( getAverageReadingRate() ).toBe( 300 );
	} );

	it.each( [ 'abc', '0', '-50', '' ] )(
		'falls back to the default rate for an invalid translation (%s)',
		( rate ) => {
			translate( rate );
			expect( getAverageReadingRate() ).toBe( 189 );
		}
	);
} );
