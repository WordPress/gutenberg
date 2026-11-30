import { describe, expect, it } from 'vitest';
import { ADMIN_THEME_COLORS, getAdminThemeColors } from '../index';

// WCAG contrast between two `#rrggbb` colors.
function getContrast( a: string, b: string ) {
	const [ la, lb ] = [ a, b ].map( ( hex ) => {
		const [ r, g, c ] = [ 1, 3, 5 ].map( ( i ) => {
			const v = parseInt( hex.slice( i, i + 2 ), 16 ) / 255;
			return v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
		} );
		return 0.2126 * r + 0.7152 * g + 0.0722 * c;
	} );
	return ( Math.max( la, lb ) + 0.05 ) / ( Math.min( la, lb ) + 0.05 );
}

// Legacy consumers put white text on `--wp-admin-theme-color`, which
// `ThemeProvider` sets to the scheme's primary color unchanged.
describe( 'ADMIN_THEME_COLORS', () => {
	it.each( [ ...ADMIN_THEME_COLORS ] )(
		'keeps white text readable on the %s primary color',
		( _scheme, { primary } ) => {
			expect( getContrast( primary, '#ffffff' ) ).toBeGreaterThanOrEqual(
				4.5
			);
		}
	);

	// The Global Styles shadow controls draw it as text on `#f0f0f0`. The
	// Ectoplasm primary should not read worse there than the former `#646c3e`.
	it( 'keeps the Ectoplasm primary readable as text on the panel background', () => {
		expect(
			getContrast(
				ADMIN_THEME_COLORS.get( 'ectoplasm' )!.primary,
				'#f0f0f0'
			)
		).toBeGreaterThanOrEqual( getContrast( '#646c3e', '#f0f0f0' ) );
	} );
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
