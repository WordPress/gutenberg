import { get, OKLCH, type PlainColorObject } from 'colorjs.io/fn';

/**
 * Hue-shift amplitudes, in degrees, keyed by OKLCH anchor hue. `light` is the
 * full shift reached at white and `dark` the full shift reached at black.
 *
 * Most anchors are least-squares fits of the hue drift in Primer Prism's
 * example palette (https://github.com/primer/prism, commit 5bc512f), converted
 * from HSLuv to OKLCH and using each family's fifth step as the seed. The 96°
 * anchor keeps a hand-tuned lemon-to-amber yellow. These are art-direction
 * choices, not perceptual constants. Cyan and teal interpolate between the
 * green and blue anchors.
 */
const HUE_SHIFT_ANCHORS = [
	{ hue: 24.44, light: -1.99, dark: -13.05 }, // red
	{ hue: 34.03, light: 2.9, dark: -4.7 }, // coral
	{ hue: 48.8, light: 17.14, dark: -9.68 }, // orange
	{ hue: 79.25, light: 21.96, dark: -20.02 }, // yellow
	{ hue: 96, light: 10, dark: -30 }, // lemon yellow
	{ hue: 148.39, light: 3.46, dark: 2.48 }, // green
	{ hue: 254.98, light: -27.77, dark: 8.19 }, // blue
	{ hue: 297.44, light: 17.34, dark: -10.03 }, // purple
	{ hue: 347.46, light: -2.78, dark: -4.05 }, // pink
] as const;

// Seeds below this chroma get no hue shift. The shift fades in over the next
// `NEUTRAL_FADE_RANGE`, so near-gray seeds stay neutral.
const NEUTRAL_CHROMA = 0.005;
const NEUTRAL_FADE_RANGE = 0.025;

// Pale colors start losing chroma at `COMPRESSION_START` and reach the full
// compression at `COMPRESSION_START + COMPRESSION_RANGE`.
const COMPRESSION_START = 0.8;
const COMPRESSION_RANGE = 0.15;
// Chroma capacity at which compression halves the available chroma.
const COMPRESSION_KNEE = 0.18;

function smoothstep( value: number ) {
	const t = Math.max( 0, Math.min( 1, value ) );
	return t * t * ( 3 - 2 * t );
}

function normalizeHue( hue: number ) {
	return ( ( hue % 360 ) + 360 ) % 360;
}

/**
 * Interpolate the anchor amplitudes linearly around the hue circle, including
 * across the 0°/360° seam.
 *
 * @param hue Seed hue in degrees.
 */
function getHueShiftAmplitudes( hue: number ) {
	const first = HUE_SHIFT_ANCHORS[ 0 ];
	const last = HUE_SHIFT_ANCHORS[ HUE_SHIFT_ANCHORS.length - 1 ];
	const anchors = [
		{ ...last, hue: last.hue - 360 },
		...HUE_SHIFT_ANCHORS,
		{ ...first, hue: first.hue + 360 },
	];
	const h = normalizeHue( hue );
	for ( let i = 1; i < anchors.length; i++ ) {
		const start = anchors[ i - 1 ];
		const end = anchors[ i ];
		if ( h <= end.hue ) {
			const t = ( h - start.hue ) / ( end.hue - start.hue );
			return {
				light: start.light + ( end.light - start.light ) * t,
				dark: start.dark + ( end.dark - start.dark ) * t,
			};
		}
	}
	return { light: 0, dark: 0 };
}

/**
 * Return the hue for a ramp color at the given OKLCH lightness.
 *
 * The hue equals the seed hue at the seed lightness and drifts smoothly toward
 * a hue-specific direction as the color approaches white or black:
 *
 *     H(L) = Hs + w · ( A_light · S( ( L - Ls ) / ( 1 - Ls ) )
 *                     + A_dark  · S( ( Ls - L ) / Ls ) )
 *
 * where S is smoothstep and w fades the shift out for near-gray seeds.
 *
 * @param seed      Seed color.
 * @param lightness Target OKLCH lightness.
 * @return Hue in degrees, or the seed hue when the seed is achromatic.
 */
export function getHueAtLightness(
	seed: PlainColorObject,
	lightness: number
): number {
	const seedChroma = get( seed, [ OKLCH, 'c' ] );
	const seedHue = get( seed, [ OKLCH, 'h' ] );
	if (
		seedHue === null ||
		! Number.isFinite( seedHue ) ||
		seedChroma < NEUTRAL_CHROMA
	) {
		return seedHue;
	}

	const seedLightness = get( seed, [ OKLCH, 'l' ] );
	const weight = smoothstep(
		( seedChroma - NEUTRAL_CHROMA ) / NEUTRAL_FADE_RANGE
	);
	const towardWhite = smoothstep(
		( lightness - seedLightness ) / Math.max( 1 - seedLightness, 0.001 )
	);
	const towardBlack = smoothstep(
		( seedLightness - lightness ) / Math.max( seedLightness, 0.001 )
	);
	const { light, dark } = getHueShiftAmplitudes( seedHue );

	return normalizeHue(
		seedHue + weight * ( light * towardWhite + dark * towardBlack )
	);
}

/**
 * Soften the chroma capacity of pale colors. High-capacity hues lose more
 * chroma than low-capacity ones, which narrows the vividness gap between hues
 * without forcing them to the same chroma.
 *
 * Inspired by Colm Tuite's proposal to compress the most colorful hues
 * (https://x.com/colmtuite/status/2074478395753148700). The soft-knee curve is
 * our own.
 *
 * @param capacity  Available chroma at the target lightness and hue.
 * @param lightness Target OKLCH lightness.
 */
export function compressChromaCapacity( capacity: number, lightness: number ) {
	const amount = smoothstep(
		( lightness - COMPRESSION_START ) / COMPRESSION_RANGE
	);
	return capacity / ( 1 + ( amount * capacity ) / COMPRESSION_KNEE );
}
