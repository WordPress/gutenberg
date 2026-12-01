import { ColorSpace, get, OKLCH, sRGB } from 'colorjs.io/fn';
import { buildRamp } from './lib/index.ts';
import {
	clampAccentScaleReferenceLightness,
	computeBetterFgColorDirection,
} from './lib/utils.ts';
import {
	BG_RAMP_CONFIG,
	ACCENT_RAMP_CONFIG,
	PRIMARY_RAMP_CONFIGS,
} from './lib/ramp-configs.ts';
import type {
	RampResult as InternalRampResult,
	RampDirection,
	Ramp,
} from './lib/types.ts';
import {
	clampToGamut,
	getContrast,
	parseSeedColor,
} from './lib/color-utils.ts';
import { CONTRAST_COMBINATIONS } from './lib/constants.ts';
import { NEUTRAL_CONTRAST_SURFACES } from '../semantic-color-contrast-pairs.ts';
import {
	getRampConfig,
	holdSeed,
	withLightFillLabel,
	type ContrastLevel,
} from './lib/contrast-levels.ts';
export { DEFAULT_SEED_COLORS } from './lib/constants.ts';
export {
	CONTRAST_LEVELS,
	normalizeContrastLevel,
	type ContrastLevel,
} from './lib/contrast-levels.ts';

/**
 * Creates a background ramp.
 * @param seed  The seed color for the background ramp.
 * @param level The contrast level. `standard` gives the standard ramp.
 */
export function buildBgRamp( seed: string, level: ContrastLevel = 'standard' ) {
	if ( typeof seed !== 'string' || seed.trim() === '' ) {
		throw new Error( 'Seed color must be a non-empty string' );
	}

	if ( level === 'standard' ) {
		return buildRamp( seed, BG_RAMP_CONFIG );
	}

	// The config depends on whether the page is dark, which is the direction
	// the ramp takes from its seed.
	const { better: direction } = computeBetterFgColorDirection(
		clampToGamut( parseSeedColor( seed ) )
	);
	return buildRamp( seed, getRampConfig( 'bg', level, direction ) );
}

// How much an accent fill's contrast with the page may drop at `more`
// before the seed is held instead.
const FILL_WEAKENING_TOLERANCE = 0.98;

const STEP_TO_PIN = 'surface2';
function getBgRampInfo( ramp: InternalRampResult ): {
	mainDirection: RampDirection;
	pinLightness: {
		stepName: keyof Ramp;
		value: number;
	};
} {
	// The ramp holds colors as strings, and may be prebuilt rather than built
	// from a seed, which registers the color space parsing them needs.
	ColorSpace.register( sRGB );

	return {
		mainDirection: ramp.direction,
		pinLightness: {
			stepName: STEP_TO_PIN,
			value: clampAccentScaleReferenceLightness(
				get( ramp.ramp[ STEP_TO_PIN ], [ OKLCH, 'l' ] ),
				ramp.direction
			),
		},
	};
}

/**
 * Returns the neutral surface with the least contrast against the text
 * endpoint, which the primary ramp's fills and text must also clear.
 *
 * @param bgRamp The background ramp.
 * @return The neutral surface color.
 */
function getNeutralSurface( bgRamp: InternalRampResult ) {
	const endpoint = bgRamp.direction === 'lighter' ? '#fff' : '#000';
	return Object.values( NEUTRAL_CONTRAST_SURFACES )
		.map( ( step ) => bgRamp.ramp[ step ] )
		.reduce( ( worst, next ) =>
			getContrast( next, endpoint ) < getContrast( worst, endpoint )
				? next
				: worst
		);
}

/**
 * Creates an accent ramp (ie used by primary, success, info, warning and error
 * ramps).
 * @param name   The accent ramp name.
 * @param seed   The seed color for the accent ramp.
 * @param bgRamp The ramp of the background on which the accent is shown.
 * @param level  The contrast level. `standard` gives the standard ramp.
 */
export function buildAccentRamp(
	name: string,
	seed: string,
	bgRamp?: InternalRampResult,
	level: ContrastLevel = 'standard'
): InternalRampResult {
	if ( typeof seed !== 'string' || seed.trim() === '' ) {
		throw new Error( 'Seed color must be a non-empty string' );
	}

	const bgRampInfo = bgRamp ? getBgRampInfo( bgRamp ) : undefined;
	const isPrimary = name === 'primary' && !! bgRamp;
	const direction = bgRamp?.direction ?? 'darker';
	const standardConfig = isPrimary
		? PRIMARY_RAMP_CONFIGS[ direction ]
		: ACCENT_RAMP_CONFIG;
	const rampInfo = isPrimary
		? {
				...bgRampInfo,
				neutralSurface: getNeutralSurface( bgRamp ),
			}
		: bgRampInfo;
	if ( level === 'standard' ) {
		return buildRamp( seed, standardConfig, rampInfo );
	}

	const config = getRampConfig(
		isPrimary ? 'primary' : 'accent',
		level,
		direction
	);
	const result = buildRamp( seed, config, rampInfo );
	if ( level !== 'more' || ! bgRamp ) {
		return result;
	}

	// Adjusting the seed so its label reaches the higher target must not
	// pull the fill towards the page, which would make buttons weaker.
	const page = bgRamp.ramp.surface2;
	const standardFill = buildRamp( seed, standardConfig, rampInfo ).ramp
		.bgFill1;
	const standardFillContrast = getContrast( standardFill, page );
	const weakensFill = ( ramp: InternalRampResult ) =>
		getContrast( ramp.ramp.bgFill1, page ) <
		standardFillContrast * FILL_WEAKENING_TOLERANCE;
	if ( ! weakensFill( result ) ) {
		return result;
	}

	// A light label darkens a mid-tone fill rather than lightening it.
	const lightLabel = buildRamp(
		seed,
		withLightFillLabel( config ),
		rampInfo
	);
	if ( ! weakensFill( lightLabel ) ) {
		return lightLabel;
	}

	// Otherwise keep the standard fill and label.
	return buildRamp(
		standardFill,
		holdSeed( config, standardConfig ),
		rampInfo
	);
}

/**
 * Checks that all bg/fg combinations generated by the ramps meet contrast
 * targets.
 * @param params
 * @param params.bgRamp
 * @param params.accentRamps
 */
export function checkAccessibleCombinations( {
	bgRamp,
	accentRamps = [],
}: {
	bgRamp: InternalRampResult;
	accentRamps?: InternalRampResult[];
} ) {
	const unmetTargets: {
		bgName: keyof Ramp;
		bgColor: string;
		fgName: keyof Ramp;
		fgColor: string;
		unmetContrast: number;
		achievedContrast: number;
	}[] = [];

	// Assess combinations within each ramp
	[ bgRamp, ...accentRamps ].forEach( ( ramp ) => {
		CONTRAST_COMBINATIONS.forEach( ( { bgs, fgs, target } ) => {
			for ( const bg of bgs ) {
				for ( const fg of fgs ) {
					const bgColor = ramp.ramp[ bg ];
					const fgColor = ramp.ramp[ fg ];
					const achievedContrast = getContrast( bgColor, fgColor );
					if ( achievedContrast < target ) {
						unmetTargets.push( {
							bgName: bg,
							bgColor,
							fgName: fg,
							fgColor,
							unmetContrast: target,
							achievedContrast,
						} );
					}
				}
			}
		} );
	} );
	// Assess each accent ramp's fg color against bg ramp
	accentRamps.forEach( ( ramp ) => {
		CONTRAST_COMBINATIONS.forEach( ( { bgs, fgs, target } ) => {
			for ( const bg of bgs ) {
				for ( const fg of fgs ) {
					const bgColor = bgRamp.ramp[ bg ];
					const fgColor = ramp.ramp[ fg ];
					const achievedContrast = getContrast( bgColor, fgColor );
					if ( achievedContrast < target ) {
						unmetTargets.push( {
							bgName: bg,
							bgColor,
							fgName: fg,
							fgColor,
							unmetContrast: target,
							achievedContrast,
						} );
					}
				}
			}
		} );
	} );

	return unmetTargets;
}

export type RampResult = InternalRampResult;
