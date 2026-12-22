import { describe, expect, it } from 'vitest';
import { buildAccentRamp, buildBgRamp } from '..';
import colorTokens from '../../prebuilt/ts/color-tokens';

describe( 'ramp purpose', () => {
	it( 'omits steps with no semantic consumer or downstream dependency', () => {
		const background = buildBgRamp( '#fcfcfc' );
		const accent = buildAccentRamp( 'primary', '#3858e9', background );

		for ( const { ramp } of [ background, accent ] ) {
			expect( ramp ).not.toHaveProperty( 'fgSurface1' );
		}
	} );

	it.each( [
		// Neutral controls rest at the emphasis of the text around them.
		[ 'bg-fgSurface4', 'foreground-interactive-neutral' ],
		[ 'bg-fgSurface5', 'foreground-interactive-neutral-active' ],
		// Colored controls rest where they keep the most color.
		[ 'primary-fgSurface3', 'foreground-interactive-brand' ],
		[ 'primary-fgSurface4', 'foreground-interactive-brand-active' ],
		[ 'error-fgSurface3', 'foreground-interactive-error' ],
		[ 'error-fgSurface4', 'foreground-interactive-error-active' ],
	] as const )( 'maps %s to %s', ( step, token ) => {
		expect( colorTokens[ step ] ).toContain( token );
	} );
} );
