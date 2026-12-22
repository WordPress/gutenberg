import { ColorSpace, getLuminance, sRGB, to } from 'colorjs.io/fn';

/**
 * Reference shadow opacity on white. On other backgrounds, the scale is the
 * opacity that darkens them by the same perceived amount, divided by this.
 */
const REFERENCE_OPACITY = 0.05;

/**
 * Highest scale. Near black, a black shadow has little left to darken, so no
 * opacity reaches the target and the shadow shows less.
 */
const SCALE_MAX = 5;

/**
 * Highest opacity for any single layer once scaled, so the heaviest layers
 * don't turn into a solid dark band on dark backgrounds.
 */
const LAYER_OPACITY_MAX = 0.25;

/**
 * Opacity of the white ring that replaces the black one on dark backgrounds.
 * It isn't scaled.
 */
const RING_OPACITY_DARK = 0.1;

/**
 * Backgrounds darker than this CIELAB lightness (L*) get the white ring. On
 * them, a black ring barely shows against the page.
 */
const RING_LIGHTNESS_MAX = 50;

/**
 * A black shadow layer, with its opacity on a white background.
 */
type ShadowLayer = {
	offsetY: number;
	blur: number;
	spread?: number;
	opacity: number;
	/**
	 * The ring around the surface, which turns white on dark backgrounds.
	 */
	ring?: boolean;
};

/**
 * Layers that draw the edge of a raised surface, in place of a stroke: a 1px
 * ring around it and a short contact shadow under it. Every level starts with
 * them.
 */
export const SHADOW_EDGE: ShadowLayer[] = [
	{ offsetY: 0, blur: 0, spread: 1, opacity: 0.08, ring: true },
	{ offsetY: 1, blur: 1, opacity: 0.06 },
];

type ShadowLevel = 'xs' | 'sm' | 'md' | 'lg';

/**
 * The soft layers of each shadow level, without the edge: four black layers,
 * with their opacity on a white background. Keep in sync with
 * `tokens/shadow.json`, which holds the default values (tested in
 * `test/shadow.test.ts`).
 */
export const SHADOW_SOFT: Record< ShadowLevel, ShadowLayer[] > = {
	xs: [
		{ offsetY: 1, blur: 1, opacity: 0.03 },
		{ offsetY: 1, blur: 2, opacity: 0.02 },
		{ offsetY: 3, blur: 3, opacity: 0.02 },
		{ offsetY: 4, blur: 4, opacity: 0.01 },
	],
	sm: [
		{ offsetY: 1, blur: 2, opacity: 0.05 },
		{ offsetY: 2, blur: 3, opacity: 0.04 },
		{ offsetY: 6, blur: 6, opacity: 0.03 },
		{ offsetY: 8, blur: 8, opacity: 0.02 },
	],
	md: [
		{ offsetY: 2, blur: 3, opacity: 0.05 },
		{ offsetY: 4, blur: 5, opacity: 0.04 },
		{ offsetY: 12, blur: 12, opacity: 0.03 },
		{ offsetY: 16, blur: 16, opacity: 0.02 },
	],
	lg: [
		{ offsetY: 5, blur: 15, opacity: 0.08 },
		{ offsetY: 15, blur: 27, opacity: 0.07 },
		{ offsetY: 30, blur: 36, opacity: 0.04 },
		{ offsetY: 50, blur: 43, opacity: 0.02 },
	],
};

/**
 * Each outer shadow level: `SHADOW_EDGE` followed by the level's soft layers.
 */
export const SHADOW_LEVELS = Object.fromEntries(
	Object.entries( SHADOW_SOFT ).map( ( [ level, layers ] ) => [
		level,
		[ ...SHADOW_EDGE, ...layers ],
	] )
) as Record< ShadowLevel, ShadowLayer[] >;

/**
 * CIELAB lightness (L*) of a color, from its sRGB channels.
 *
 * @param coords sRGB channels, 0 to 1.
 */
function lightness( coords: number[] ): number {
	const y = getLuminance( {
		space: sRGB,
		coords: coords as [ number, number, number ],
		alpha: 1,
	} );
	const f =
		y > 216 / 24389 ? Math.cbrt( y ) : ( ( 24389 / 27 ) * y + 16 ) / 116;
	return 116 * f - 16;
}

/**
 * How much a black shadow at `opacity` darkens the background, in L*.
 * Browsers composite in gamma-encoded sRGB, so each channel scales by
 * `1 − opacity`.
 *
 * @param coords  Background sRGB channels, 0 to 1.
 * @param opacity Shadow opacity.
 */
function darkening( coords: number[], opacity: number ): number {
	return (
		lightness( coords ) -
		lightness( coords.map( ( channel ) => channel * ( 1 - opacity ) ) )
	);
}

/**
 * Get how much to strengthen the shadows for a background color.
 *
 * Black shadows show less on darker backgrounds. The scale is chosen so a
 * shadow darkens the background by the same perceived amount (CIELAB ΔL*) as
 * it does on white: 1 on white, rising on darker backgrounds, and capped at 5.
 *
 * @param background An sRGB-parseable background color.
 * @return Multiplier for every layer's opacity, rounded to one decimal.
 */
export function getShadowScale( background: string ): number {
	ColorSpace.register( sRGB );
	const coords = to( background, sRGB ).coords.map( ( channel ) =>
		Math.min( Math.max( channel ?? 0, 0 ), 1 )
	);
	const target = darkening( [ 1, 1, 1 ], REFERENCE_OPACITY );
	const max = REFERENCE_OPACITY * SCALE_MAX;

	if ( darkening( coords, max ) <= target ) {
		return SCALE_MAX;
	}

	// Darkening grows with opacity, so a binary search finds the match.
	let low = 0;
	let high = max;
	for ( let i = 0; i < 20; i++ ) {
		const mid = ( low + high ) / 2;
		if ( darkening( coords, mid ) < target ) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return Math.round( ( high / REFERENCE_OPACITY ) * 10 ) / 10;
}

const toHexAlpha = ( opacity: number ) =>
	Math.round( opacity * 255 )
		.toString( 16 )
		.padStart( 2, '0' );

/**
 * Get the shadow custom properties for a background color, in the same format
 * as the static design tokens stylesheet: `--wpds-shadow-edge`, the
 * `--wpds-shadow-soft-*` layers without the edge, and the
 * `--wpds-shadow-outer-*` levels made of both.
 *
 * Every black layer's opacity is scaled for the background. On a dark
 * background, the ring turns white, since a black one barely shows there.
 *
 * @param background An sRGB-parseable background color.
 * @return Custom property name and value pairs.
 */
export function shadowTokensCSS( background: string ): [ string, string ][] {
	const scale = getShadowScale( background );
	ColorSpace.register( sRGB );
	const isDark =
		lightness(
			to( background, sRGB ).coords.map( ( channel ) =>
				Math.min( Math.max( channel ?? 0, 0 ), 1 )
			)
		) < RING_LIGHTNESS_MAX;

	const toCSS = ( layers: ShadowLayer[] ) =>
		layers
			.map( ( { offsetY, blur, spread = 0, opacity, ring } ) => {
				// Like the token build, leave out trailing zero lengths.
				const lengths = [ 0, offsetY, blur, spread ];
				while ( lengths.length > 2 && lengths.at( -1 ) === 0 ) {
					lengths.pop();
				}
				const length = lengths
					.map( ( value ) => `${ value }px` )
					.join( ' ' );
				if ( ring && isDark ) {
					return `${ length } #ffffff${ toHexAlpha(
						RING_OPACITY_DARK
					) }`;
				}
				return `${ length } #000000${ toHexAlpha(
					Math.min( opacity * scale, LAYER_OPACITY_MAX )
				) }`;
			} )
			.join( ', ' );

	return [
		[ '--wpds-shadow-edge', toCSS( SHADOW_EDGE ) ],
		...Object.entries( SHADOW_SOFT ).map(
			( [ level, layers ] ): [ string, string ] => [
				`--wpds-shadow-soft-${ level }`,
				toCSS( layers ),
			]
		),
		...Object.entries( SHADOW_LEVELS ).map(
			( [ level, layers ] ): [ string, string ] => [
				`--wpds-shadow-outer-${ level }`,
				toCSS( layers ),
			]
		),
	];
}
