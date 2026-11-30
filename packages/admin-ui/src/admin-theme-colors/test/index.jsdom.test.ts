import { describe, expect, it } from 'vitest';
import { ADMIN_THEME_COLORS, getAdminThemeColors } from '../index';

// WCAG contrast of white text on a `#rrggbb` color.
function getWhiteContrast( hex: string ) {
	const [ r, g, b ] = [ 1, 3, 5 ].map( ( i ) => {
		const c = parseInt( hex.slice( i, i + 2 ), 16 ) / 255;
		return c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return 1.05 / ( 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05 );
}

// Legacy consumers put white text on `--wp-admin-theme-color`, which
// `ThemeProvider` sets to the scheme's primary color unchanged.
describe( 'ADMIN_THEME_COLORS', () => {
	it.each( [ ...ADMIN_THEME_COLORS ] )(
		'keeps white text readable on the %s primary color',
		( _scheme, { primary } ) => {
			expect( getWhiteContrast( primary ) ).toBeGreaterThanOrEqual( 4.5 );
		}
	);
} );

describe( 'getAdminThemeColors', () => {
	it( 'should return the colors for the admin theme from the body class', () => {
		document.body.className = 'foo admin-color-coffee bar';

		expect( getAdminThemeColors() ).toEqual( {
			primary: '#916745',
			background: '#5b534d',
		} );
	} );

	it( 'should fall back to the modern scheme colors when no admin-color class is present', () => {
		document.body.className = 'foo bar';

		expect( getAdminThemeColors() ).toEqual( {
			primary: '#3858e9',
			background: '#121514',
		} );
	} );

	it( 'should fall back to the default colors for an unknown scheme', () => {
		document.body.className = 'admin-color-unknown';

		expect( getAdminThemeColors() ).toEqual( {
			primary: '#3858e9',
			background: '#121514',
		} );
	} );
} );
