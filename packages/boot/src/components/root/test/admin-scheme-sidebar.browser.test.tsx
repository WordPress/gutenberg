import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { getAdminThemeColors } from '@wordpress/admin-ui';
import { ThemeProvider } from '@wordpress/theme';
import styles from '../style.module.scss';

function hexToChannels( hex: string ) {
	return [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) );
}

describe( 'admin color scheme sidebar', () => {
	afterEach( () => {
		document.body.className = '';
	} );

	// The sidebar should stay close to the `$base-color` of the Core scheme in
	// WordPress 7.1 and later. Ectoplasm matches its original Core color.
	// `tolerance` is the largest difference allowed in each sRGB channel.
	it.each( [
		{ scheme: 'blue', core: '#245278', tolerance: 4 },
		{ scheme: 'sunrise', core: '#8a312d', tolerance: 4 },
		{ scheme: 'ectoplasm', core: '#523f6d', tolerance: 0 },
	] )(
		'matches the Core sidebar color in the $scheme scheme',
		async ( { scheme, core, tolerance } ) => {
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
				).toBeLessThanOrEqual( tolerance );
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

	// Ectoplasm's brand fill should stay close to Core's original lime.
	it( 'keeps the Ectoplasm brand fill close to Core lime with a dark label', async () => {
		document.body.className = 'admin-color-ectoplasm';

		const view = await render(
			<ThemeProvider color={ getAdminThemeColors() }>
				<div
					style={ {
						background:
							'var(--wpds-color-background-interactive-brand-strong)',
						color: 'var(--wpds-color-foreground-interactive-brand-strong)',
					} }
				>
					button
				</div>
			</ThemeProvider>
		);

		const { backgroundColor, color } = getComputedStyle(
			view.getByText( 'button' ).element()
		);
		const fill = backgroundColor.match( /\d+/g )!.map( Number );
		const label = color.match( /\d+/g )!.map( Number );

		hexToChannels( '#a3b745' ).forEach( ( channel, index ) => {
			expect( Math.abs( channel - fill[ index ] ) ).toBeLessThanOrEqual(
				16
			);
		} );
		// A dark label, close to black.
		label.slice( 0, 3 ).forEach( ( channel ) => {
			expect( channel ).toBeLessThanOrEqual( 40 );
		} );
	} );
} );
