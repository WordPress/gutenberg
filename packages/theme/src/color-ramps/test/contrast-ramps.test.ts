import { ColorSpace, get, OKLCH, sRGB } from 'colorjs.io/fn';
import { describe, expect, it } from 'vitest';
import {
	buildAccentRamp,
	buildBgRamp,
	CONTRAST_LEVELS,
	DEFAULT_SEED_COLORS,
	normalizeContrastLevel,
	type ContrastLevel,
	type RampResult,
} from '..';
import { getContrast } from '../lib/color-utils';
import { getRampConfig } from '../lib/contrast-levels';
import {
	ACCENT_RAMP_CONFIG,
	BG_RAMP_CONFIG,
	PRIMARY_RAMP_CONFIGS,
} from '../lib/ramp-configs';

const LIGHT = DEFAULT_SEED_COLORS.background;
const DARK = '#1e1e1e';
const SIDEBAR = '#25292b';
const BACKGROUNDS = [ LIGHT, DARK, SIDEBAR ];

const ACCENT_NAMES = [
	'primary',
	'info',
	'success',
	'caution',
	'warning',
	'error',
] as const;
const STATUS_NAMES = [
	'info',
	'success',
	'caution',
	'warning',
	'error',
] as const;

function buildTheme(
	background: string,
	level: ContrastLevel,
	primary: string = DEFAULT_SEED_COLORS.primary
) {
	const bg = buildBgRamp( background, level );
	const accents = Object.fromEntries(
		ACCENT_NAMES.map( ( name ) => [
			name,
			buildAccentRamp(
				name,
				name === 'primary' ? primary : DEFAULT_SEED_COLORS[ name ],
				bg,
				level
			),
		] )
	) as Record< ( typeof ACCENT_NAMES )[ number ], RampResult >;
	return { bg, accents };
}

/**
 * Contrast of each role against the page.
 *
 * @param theme The theme to measure.
 * @return The contrast of each role.
 */
function roles( theme: ReturnType< typeof buildTheme > ) {
	const { bg, accents } = theme;
	const page = bg.ramp.surface2;
	const vsPage = ( color: string ) => getContrast( color, page );
	return {
		body: vsPage( bg.ramp.fgSurface4 ),
		weak: vsPage( bg.ramp.fgSurface3 ),
		disabled: vsPage( bg.ramp.fgSurface2 ),
		link: vsPage( accents.primary.ramp.fgSurface3 ),
		focus: vsPage( accents.primary.ramp.stroke3 ),
		field: vsPage( bg.ramp.stroke3 ),
		separator: vsPage( bg.ramp.stroke2 ),
		weakSeparator: vsPage( bg.ramp.stroke1 ),
		weakSurface: vsPage( bg.ramp.surface1 ),
		hoverFill: vsPage( bg.ramp.surface4 ),
		disabledFill: vsPage( bg.ramp.surface5 ),
		brandFill: vsPage( accents.primary.ramp.bgFill1 ),
		brandLabel: getContrast(
			accents.primary.ramp.fgFill,
			accents.primary.ramp.bgFill1
		),
		// How far a pressed link is from a resting one.
		pressedLink: getContrast(
			accents.primary.ramp.fgSurface3,
			accents.primary.ramp.fgSurface4
		),
		pressedErrorLink: getContrast(
			accents.error.ramp.fgSurface3,
			accents.error.ramp.fgSurface4
		),
	};
}

function chroma( color: string ) {
	ColorSpace.register( sRGB );
	return get( color, [ OKLCH, 'c' ] ) ?? 0;
}

describe( 'contrast levels', () => {
	it( 'produces the standard ramps at standard', () => {
		expect( buildBgRamp( SIDEBAR, 'standard' ) ).toEqual(
			buildBgRamp( SIDEBAR )
		);
		const bg = buildBgRamp( LIGHT );
		for ( const name of [ 'primary', 'info' ] ) {
			expect(
				buildAccentRamp( name, '#3858e9', bg, 'standard' )
			).toEqual( buildAccentRamp( name, '#3858e9', bg ) );
		}
	} );

	it.each(
		BACKGROUNDS.flatMap( ( background ) =>
			CONTRAST_LEVELS.map( ( level ) => [ background, level ] as const )
		)
	)(
		'builds every ramp without warnings on %s at %s',
		( background, level ) => {
			const { bg, accents } = buildTheme( background, level );
			expect( bg.warnings ?? [] ).toEqual( [] );
			for ( const accent of Object.values( accents ) ) {
				expect( accent.warnings ?? [] ).toEqual( [] );
			}
		}
	);

	it.each( BACKGROUNDS )(
		'keeps the order of the roles at every level on %s',
		( background ) => {
			for ( const level of CONTRAST_LEVELS ) {
				const r = roles( buildTheme( background, level ) );
				expect( r.body ).toBeGreaterThan( r.weak );
				expect( r.weak ).toBeGreaterThan( r.disabled );
				expect( r.field ).toBeGreaterThan( r.separator );
				expect( r.separator ).toBeGreaterThan( r.weakSeparator );
				expect( r.disabledFill ).toBeGreaterThan( r.hoverFill );
				expect( r.hoverFill ).toBeGreaterThan( r.weakSurface );
			}
		}
	);

	it.each( BACKGROUNDS )(
		'strengthens every role at more on %s',
		( background ) => {
			const standard = roles( buildTheme( background, 'standard' ) );
			const more = roles( buildTheme( background, 'more' ) );
			for ( const role of [
				'body',
				'weak',
				'disabled',
				'link',
				'focus',
				'field',
				'separator',
				'weakSeparator',
				'weakSurface',
				'hoverFill',
				'disabledFill',
			] as const ) {
				expect( more[ role ] ).toBeGreaterThan( standard[ role ] );
			}
			expect( more.weak ).toBeGreaterThanOrEqual( 7 );
			expect( more.link ).toBeGreaterThanOrEqual( 7 );
			expect( more.field ).toBeGreaterThanOrEqual( 3 );
			expect( more.separator ).toBeGreaterThanOrEqual( 3 );
		}
	);

	it( 'uses pure black for body text at more on a light page', () => {
		expect( buildBgRamp( LIGHT, 'more' ).ramp.fgSurface4 ).toBe( '#000' );
	} );

	it.each( BACKGROUNDS )(
		'stops weak text and links near AAA at more on %s',
		( background ) => {
			const more = roles( buildTheme( background, 'more' ) );
			// 7:1 against the raised surface, a little more against the page.
			expect( more.weak ).toBeLessThan( 9 );
			expect( more.link ).toBeLessThan( 9 );
			expect( more.body / more.weak ).toBeGreaterThan( 1.5 );
		}
	);

	it.each( BACKGROUNDS )(
		'keeps pressed links apart from resting links at every level on %s',
		( background ) => {
			for ( const level of CONTRAST_LEVELS ) {
				const r = roles( buildTheme( background, level ) );
				expect( r.pressedLink ).toBeGreaterThanOrEqual( 1.5 );
				expect( r.pressedErrorLink ).toBeGreaterThanOrEqual( 1.5 );
			}
		}
	);

	it.each( BACKGROUNDS )(
		'keeps the tint of status text at every level on %s',
		( background ) => {
			const standard = buildTheme( background, 'standard' );
			for ( const level of CONTRAST_LEVELS ) {
				const { bg, accents } = buildTheme( background, level );
				for ( const name of STATUS_NAMES ) {
					const text = accents[ name ].ramp.fgSurface4;
					expect( text ).not.toBe( bg.ramp.fgSurface4 );
					expect( chroma( text ) ).toBeGreaterThanOrEqual(
						chroma( standard.accents[ name ].ramp.fgSurface4 ) * 0.9
					);
				}
			}
		}
	);

	it.each( BACKGROUNDS )(
		'softens text and strokes at less on %s, within WCAG AA',
		( background ) => {
			const standard = roles( buildTheme( background, 'standard' ) );
			const less = roles( buildTheme( background, 'less' ) );
			for ( const role of [
				'body',
				'disabled',
				'field',
				'separator',
			] as const ) {
				expect( less[ role ] ).toBeLessThan( standard[ role ] );
			}
			expect( less.weak ).toBeGreaterThanOrEqual( 4.5 );
			expect( less.link ).toBeGreaterThanOrEqual( 4.5 );
			expect( less.focus ).toBeGreaterThanOrEqual( 3 );
			// Solid fills and their labels hold.
			expect( less.brandFill ).toBeCloseTo( standard.brandFill, 1 );
			expect( less.brandLabel ).toBeCloseTo( standard.brandLabel, 1 );
		}
	);

	it.each( [
		[ LIGHT, '#3858e9' ],
		[ DARK, '#3858e9' ],
		[ SIDEBAR, '#3858e9' ],
		[ LIGHT, '#2f8f83' ],
	] )(
		'keeps the brand fill at least as strong at more on %s with %s',
		( background, primary ) => {
			const standard = roles(
				buildTheme( background, 'standard', primary )
			);
			const more = roles( buildTheme( background, 'more', primary ) );
			// The fill doesn't weaken, and neither does its label. Building
			// from an adjusted seed can round white to #feffff.
			expect( more.brandFill ).toBeGreaterThan(
				standard.brandFill * 0.98
			);
			expect( more.brandLabel ).toBeGreaterThan(
				standard.brandLabel * 0.99
			);
		}
	);

	it.each( [ '#3858e9', '#2f8f83' ] )(
		'darkens the brand fill %s at more on a light page so its label reaches AAA',
		( primary ) => {
			const more = roles( buildTheme( LIGHT, 'more', primary ) );
			expect( more.brandLabel ).toBeGreaterThanOrEqual( 7 );
		}
	);
} );

describe( 'normalizeContrastLevel', () => {
	it( 'keeps known levels', () => {
		for ( const level of CONTRAST_LEVELS ) {
			expect( normalizeContrastLevel( level ) ).toBe( level );
		}
	} );

	it( 'treats unknown values as standard', () => {
		for ( const value of [ undefined, 'high', 1, null, {} ] ) {
			expect( normalizeContrastLevel( value ) ).toBe( 'standard' );
		}
	} );
} );

describe( 'getRampConfig', () => {
	it( 'returns the shipped configs at standard', () => {
		expect( getRampConfig( 'bg', 'standard', 'darker' ) ).toBe(
			BG_RAMP_CONFIG
		);
		expect( getRampConfig( 'accent', 'standard', 'lighter' ) ).toBe(
			ACCENT_RAMP_CONFIG
		);
	} );

	it( 'builds the primary ramp on its own config', () => {
		const primary = getRampConfig( 'primary', 'more', 'darker' );
		expect( primary.bgFill1 ).toEqual(
			PRIMARY_RAMP_CONFIGS.darker.bgFill1
		);
		// Strokes keep their minimum against the weakest neutral surface.
		expect( primary.stroke3.contrast.additionalReferences ).toEqual(
			PRIMARY_RAMP_CONFIGS.darker.stroke3.contrast.additionalReferences
		);
	} );

	it( 'memoizes configs', () => {
		expect( getRampConfig( 'bg', 'more', 'lighter' ) ).toBe(
			getRampConfig( 'bg', 'more', 'lighter' )
		);
	} );

	it( 'uses the direction only for the primary ramp', () => {
		expect( getRampConfig( 'bg', 'more', 'lighter' ) ).toBe(
			getRampConfig( 'bg', 'more' )
		);
		expect( getRampConfig( 'primary', 'more', 'lighter' ) ).not.toBe(
			getRampConfig( 'primary', 'more', 'darker' )
		);
	} );

	it( 'never adjusts the seed for the strongest stroke', () => {
		for ( const level of [ 'less', 'more' ] as const ) {
			expect(
				getRampConfig( 'accent', level, 'darker' ).stroke4.contrast
					.skipSeedAdjustment
			).toBe( true );
		}
	} );
} );
