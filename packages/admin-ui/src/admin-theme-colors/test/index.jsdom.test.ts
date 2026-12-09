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

	// Legacy consumers also draw it as text on light surfaces, such as the
	// Global Styles shadow controls on `#f0f0f0`. No primary should read worse
	// there than its WordPress 7.1 value.
	const WORDPRESS_7_1_PRIMARIES: Record< string, string > = {
		modern: '#3858e9',
		fresh: '#007cba',
		midnight: '#cf4339',
		coffee: '#916745',
		ocean: '#567958',
		blue: '#437aa8',
		ectoplasm: '#646c3e',
		sunrise: '#ad631e',
		light: '#007cba',
	};

	it.each( Object.entries( WORDPRESS_7_1_PRIMARIES ) )(
		'keeps the %s primary color readable as text on light surfaces',
		( scheme, former ) => {
			const primary = ADMIN_THEME_COLORS.get( scheme )?.primary;

			expect( primary ).toBeDefined();
			expect( getContrast( primary!, '#f0f0f0' ) ).toBeGreaterThanOrEqual(
				getContrast( former, '#f0f0f0' )
			);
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
