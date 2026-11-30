import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { getAdminThemeColors } from '@wordpress/admin-ui';
import { ThemeProvider } from '@wordpress/theme';
import styles from '../style.module.scss';

// Largest difference allowed in each sRGB channel, out of 255.
const TOLERANCE = 4;

function hexToChannels( hex: string ) {
	return [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) );
}

// WCAG contrast of white text on an `rgb( r, g, b )` color.
function getWhiteContrast( rgb: number[] ) {
	const [ r, g, b ] = rgb.map( ( channel ) => {
		const c = channel / 255;
		return c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return 1.05 / ( 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05 );
}

describe( 'admin color scheme sidebar', () => {
	afterEach( () => {
		document.body.className = '';
	} );

	// The sidebar should stay close to the `$base-color` of the Core scheme in
	// WordPress 7.1 and later. Ectoplasm follows its original Core colors.
	it.each( [
		{ scheme: 'blue', core: '#245278' },
		{ scheme: 'sunrise', core: '#8a312d' },
		{ scheme: 'ectoplasm', core: '#523f6d' },
	] )(
		'matches the Core sidebar color in the $scheme scheme',
		async ( { scheme, core } ) => {
			document.body.className = `admin-color-${ scheme }`;

			const view = await render(
				<ThemeProvider color={ getAdminThemeColors() }>
					<div className={ styles.layout }>sidebar</div>
				</ThemeProvider>
			);

			const sidebarColor = getComputedStyle(
				view.getByText( 'sidebar' ).element()
			).backgroundColor;
			const actual = sidebarColor.match( /\d+/g )!.map( Number );

			// An opaque color, `rgb( r, g, b )`, has no alpha channel.
			expect( actual ).toHaveLength( 3 );

			hexToChannels( core ).forEach( ( channel, index ) => {
				expect(
					Math.abs( channel - actual[ index ] )
				).toBeLessThanOrEqual( TOLERANCE );
			} );
		}
	);

	it.each( [ 'modern', 'fresh', 'midnight' ] )(
		'keeps a white label on the brand fill in the %s scheme',
		async ( scheme ) => {
			document.body.className = `admin-color-${ scheme }`;
			const onColorWarnings = vi.fn();

			const view = await render(
				<ThemeProvider
					color={ getAdminThemeColors() }
					onColorWarnings={ onColorWarnings }
				>
					<div
						style={ {
							color: 'var(--wpds-color-foreground-interactive-brand-strong)',
						} }
					>
						label
					</div>
				</ThemeProvider>
			);

			const label = getComputedStyle(
				view.getByText( 'label' ).element()
			)
				.color.match( /\d+/g )!
				.map( Number );

			// A light label, close to white.
			label.slice( 0, 3 ).forEach( ( channel ) => {
				expect( channel ).toBeGreaterThanOrEqual( 230 );
			} );
			// The label meets its contrast targets on the fill and its active state.
			expect( onColorWarnings ).toHaveBeenCalledWith( [] );
		}
	);

	// Legacy consumers put white text on `--wp-admin-theme-color`, which takes
	// the scheme's primary color unchanged.
	it.each( [
		'modern',
		'fresh',
		'light',
		'blue',
		'coffee',
		'ectoplasm',
		'midnight',
		'ocean',
		'sunrise',
	] )(
		'keeps white text readable on the legacy accent in the %s scheme',
		async ( scheme ) => {
			document.body.className = `admin-color-${ scheme }`;

			const view = await render(
				<ThemeProvider color={ getAdminThemeColors() }>
					<div
						style={ {
							color: 'var(--wp-admin-theme-color)',
						} }
					>
						accent
					</div>
				</ThemeProvider>
			);

			const accent = getComputedStyle(
				view.getByText( 'accent' ).element()
			)
				.color.match( /\d+/g )!
				.map( Number )
				.slice( 0, 3 );

			expect( getWhiteContrast( accent ) ).toBeGreaterThanOrEqual( 4.5 );
		}
	);
} );
