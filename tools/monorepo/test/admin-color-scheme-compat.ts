/**
 * Checks that the admin menu and admin bar colors in
 * `lib/compat/wordpress-7.3` still match the site editor sidebar.
 *
 * The sidebar derives its colors at runtime from the scheme seeds in
 * `@wordpress/admin-ui`. The compat stylesheets hard-code the same values for
 * Core's admin menu and admin bar. If a seed changes and the stylesheets
 * don't, the admin bar no longer matches the sidebar.
 *
 * When this fails, update the colors in the compat stylesheets and the
 * swatches in `admin-color-schemes.php`, and make the same change in Core.
 * Remove this test with `lib/compat/wordpress-7.3`.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildBgRamp } from '../../../packages/theme/src/color-ramps/index.ts';
import colorTokens from '../../../packages/theme/src/prebuilt/ts/color-tokens.ts';
import { ADMIN_THEME_COLORS } from '../../../packages/admin-ui/src/admin-theme-colors/index.ts';

const COMPAT_DIR = join(
	dirname( fileURLToPath( import.meta.url ) ),
	'../../../lib/compat/wordpress-7.3'
);

const read = ( file: string ) =>
	readFileSync( join( COMPAT_DIR, file ), 'utf8' );

/**
 * Returns the sidebar background (`background-surface-neutral-weak`) that
 * `ThemeProvider` derives from a scheme's background seed.
 *
 * @param background Background seed color.
 */
function getSidebarBackground( background: string ) {
	const { ramp } = buildBgRamp( background );
	const [ step ] = Object.entries( colorTokens ).find( ( [ , tokens ] ) =>
		tokens.includes( 'background-surface-neutral-weak' )
	)!;

	return String( ramp[ step.replace( /^bg-/, '' ) as keyof typeof ramp ] );
}

/**
 * Returns the `background` or `background-color` that the stylesheet gives a
 * selector outside media queries. When several rules match, the last one wins.
 *
 * @param css      Stylesheet.
 * @param selector Exact selector, as written in the stylesheet.
 */
function getBackground( css: string, selector: string ) {
	const rules = css
		.replace( /\/\*[\s\S]*?\*\//g, '' )
		.replace( /@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '' )
		.matchAll( /([^{}]+)\{([^{}]*)\}/g );

	let value: string | undefined;
	for ( const [ , selectors, declarations ] of rules ) {
		const matches = selectors
			.split( ',' )
			.some(
				( item ) => item.replace( /\s+/g, ' ' ).trim() === selector
			);
		const background = declarations.match(
			/background(?:-color)?:\s*(#[0-9a-f]{3,8})\b/i
		)?.[ 1 ];

		if ( matches && background ) {
			value = background.toLowerCase();
		}
	}

	return value;
}

const schemes = [ ...ADMIN_THEME_COLORS ];

describe( 'WordPress 7.3 admin color scheme compat', () => {
	const css = read( 'admin-color-schemes.css' );
	const php = read( 'admin-color-schemes.php' );

	it.each( schemes )(
		'paints the %s admin menu and admin bar with the sidebar color',
		( scheme, { background } ) => {
			const sidebar = getSidebarBackground( background );
			const scope = `:where(body.admin-color-${ scheme })`;

			expect( getBackground( css, `${ scope } #adminmenuback` ) ).toBe(
				sidebar
			);
			expect( getBackground( css, `${ scope } #wpadminbar` ) ).toBe(
				sidebar
			);
		}
	);

	it.each( schemes )(
		'shows the %s sidebar and primary colors in the Profile swatches',
		( scheme, { background, primary } ) => {
			const swatches = php
				.match(
					new RegExp( `'${ scheme }'\\s*=>\\s*array\\(([^)]*)\\)` )
				)?.[ 1 ]
				.match( /#[0-9a-f]{6}/gi );

			expect( swatches ).toContain( getSidebarBackground( background ) );
			expect( swatches ).toContain( primary.toLowerCase() );
		}
	);

	it( 'paints the front-end admin bar with the Fresh sidebar color', () => {
		const fresh = ADMIN_THEME_COLORS.get( 'fresh' )!;

		expect( getBackground( read( 'admin-bar.css' ), '#wpadminbar' ) ).toBe(
			getSidebarBackground( fresh.background )
		);
	} );
} );
