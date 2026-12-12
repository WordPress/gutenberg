import { describe, expect, it } from 'vitest';
import { isZeroRotation } from '../utils/transform';

describe( 'isZeroRotation', () => {
	it.each( [ '0', '00', '0deg', '-0deg', '+0.0rad', '.0grad', '0TURN' ] )(
		'treats %s as a zero rotation',
		( rotate ) => {
			expect( isZeroRotation( rotate ) ).toBe( true );
		}
	);

	it.each( [
		'15deg',
		'0.5deg',
		'-0.25turn',
		'10',
		'0px',
		'0 deg',
		' 0deg',
		'0deg ',
		'calc(0deg)',
		'',
		0,
		undefined,
	] )( 'does not treat %s as a zero rotation', ( rotate ) => {
		expect( isZeroRotation( rotate ) ).toBe( false );
	} );
} );
