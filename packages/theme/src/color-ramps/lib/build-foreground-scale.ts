import {
	ColorSpace,
	contrastAPCA,
	get,
	OKLCH,
	OKLCH_sRGB as OklchSrgb,
	parse,
	sRGB,
	to,
	type PlainColorObject,
} from 'colorjs.io/fn';
import { clampToGamut, getColorString, getContrast } from './color-utils.ts';
import { taperChroma } from './taper-chroma.ts';
import { getHueAtLightness } from './art-direction.ts';
import type {
	BaseRampResult,
	Ramp,
	ForegroundScaleConfig,
	ForegroundRampStep,
	RampResult,
} from './types.ts';
import { adjustContrastTarget, solveWithBisect } from './utils.ts';

type GetColorForLightness = ( lightness: number ) => PlainColorObject;

const PERCEPTUAL_INTERVAL_SERIALIZATION_TOPUP = 0.25;

function clampSerializedColorToGamut( color: string ) {
	return clampToGamut( parse( color ) );
}

function getChromaPreservingColorForLightness(
	seed: PlainColorObject,
	lightness: number
) {
	return clampToGamut( {
		space: OKLCH,
		coords: [
			lightness,
			get( seed, [ OKLCH, 'c' ] ),
			get( seed, [ OKLCH, 'h' ] ),
		],
		alpha: seed.alpha,
	} );
}

/**
 * Create an OKLCH-lightness path using the configured chroma policy. Relative
 * chroma keeps the seed's proportion of the available sRGB chroma; tapering
 * retains the configured neutral treatment. The relative-chroma cache belongs
 * to this path, so its colors must be treated as read-only.
 *
 * @param seed         Color supplying hue and chroma.
 * @param config       Foreground chroma policy.
 * @param artDirection Whether the hue shifts with lightness.
 */
function createColorForLightness(
	seed: PlainColorObject,
	config: ForegroundScaleConfig,
	artDirection: boolean
): GetColorForLightness {
	if ( config.chroma.mode === 'tapered' ) {
		const taperOptions = config.chroma.options;
		return ( lightness ) => {
			const tapered = taperChroma( seed, lightness, taperOptions );
			if ( 'l' in tapered && 'c' in tapered ) {
				return clampToGamut( {
					space: OKLCH,
					coords: [
						tapered.l,
						tapered.c,
						artDirection
							? getHueAtLightness( seed, tapered.l )
							: get( seed, [ OKLCH, 'h' ] ),
					],
					alpha: seed.alpha,
				} );
			}

			return clampToGamut( tapered );
		};
	}

	// Relative-chroma gamut searches resolve "oklch.c" by name internally.
	ColorSpace.register( OKLCH );
	const relativeSeed = to( seed, OklchSrgb );
	const relativeChroma = get( relativeSeed, [ OklchSrgb, 'c' ] );
	const hue = get( relativeSeed, [ OklchSrgb, 'h' ] );
	const colorCache = new Map< number, PlainColorObject >();

	return ( lightness ) => {
		const cachedColor = colorCache.get( lightness );
		if ( cachedColor ) {
			return cachedColor;
		}

		const color = to(
			{
				space: OklchSrgb,
				coords: [
					lightness,
					relativeChroma,
					artDirection ? getHueAtLightness( seed, lightness ) : hue,
				],
				alpha: seed.alpha,
			},
			OKLCH
		);
		colorCache.set( lightness, color );
		return color;
	};
}

function getPerceptualContrastMagnitude(
	background: PlainColorObject,
	foreground: string | PlainColorObject
) {
	return Math.abs( contrastAPCA( background, foreground ) );
}

function getConstraintReferences(
	step: ForegroundScaleConfig[ 'steps' ][ number ],
	ramp: BaseRampResult,
	backgroundRamp: BaseRampResult
) {
	return Array.from(
		new Set( [
			...step.contrast.references.map( ( name ) => ramp.ramp[ name ] ),
			...step.contrast.references.map(
				( name ) => backgroundRamp.ramp[ name ]
			),
		] )
	);
}

function meetsContrastFloor(
	color: string | PlainColorObject,
	references: readonly string[],
	target: number
) {
	return references.every(
		( reference ) => getContrast( reference, color ) >= target
	);
}

/**
 * Return the smallest log contrast ratio against the padded WCAG target.
 * Zero marks the search boundary; negative values mean at least one reference
 * fails. Final output checks use the unpadded floor instead.
 *
 * @param color      Candidate foreground.
 * @param references Background colors to check together.
 * @param target     Unpadded WCAG contrast ratio.
 */
function getContrastTargetMargin(
	color: PlainColorObject,
	references: readonly string[],
	target: number
) {
	const adjustedTarget = adjustContrastTarget( target );
	return Math.min(
		...references.map( ( reference ) =>
			Math.log( getContrast( reference, color ) / adjustedTarget )
		)
	);
}

function meetsContrastTarget(
	color: PlainColorObject,
	references: readonly string[],
	target: number
) {
	return getContrastTargetMargin( color, references, target ) >= 0;
}

/**
 * Search toward the stronger endpoint for the padded WCAG target. The caller
 * supplies a path whose contrast increases in that direction. If the endpoint
 * cannot meet the target, return it for the final warning check to assess.
 *
 * @param options                     Search inputs.
 * @param options.getColorAtLightness Color path indexed by OKLCH lightness.
 * @param options.weakColor           Starting foreground.
 * @param options.strongColor         Strongest allowed foreground.
 * @param options.references          Background colors to check together.
 * @param options.target              Unpadded WCAG contrast ratio.
 */
function findColorAtContrastTarget( {
	getColorAtLightness,
	weakColor,
	strongColor,
	references,
	target,
}: {
	getColorAtLightness: GetColorForLightness;
	weakColor: PlainColorObject;
	strongColor: PlainColorObject;
	references: readonly string[];
	target: number;
} ) {
	const weakMargin = getContrastTargetMargin( weakColor, references, target );
	if ( weakMargin >= 0 ) {
		return weakColor;
	}

	const strongMargin = getContrastTargetMargin(
		strongColor,
		references,
		target
	);
	if ( strongMargin < 0 ) {
		return strongColor;
	}

	return solveWithBisect(
		getColorAtLightness,
		( color ) => getContrastTargetMargin( color, references, target ),
		get( weakColor, [ OKLCH, 'l' ] ),
		weakMargin,
		get( strongColor, [ OKLCH, 'l' ] ),
		strongMargin
	);
}

/**
 * Position a foreground by APCA magnitude on a single-polarity lightness path.
 * Targets outside the endpoint range use the corresponding endpoint. This
 * search does not enforce WCAG; the caller checks those constraints separately.
 *
 * @param options                     Search inputs.
 * @param options.background          Fixed background for APCA comparisons.
 * @param options.getColorAtLightness Color path indexed by OKLCH lightness.
 * @param options.weakColor           Starting foreground.
 * @param options.strongColor         Color defining the strong lightness limit.
 * @param options.target              Requested APCA magnitude in Lc.
 */
function findColorAtPerceptualContrast( {
	background,
	getColorAtLightness,
	weakColor,
	strongColor,
	target,
}: {
	background: PlainColorObject;
	getColorAtLightness: GetColorForLightness;
	weakColor: PlainColorObject;
	strongColor: PlainColorObject;
	target: number;
} ) {
	const weakContrast = getPerceptualContrastMagnitude(
		background,
		weakColor
	);
	if ( target <= weakContrast ) {
		return weakColor;
	}

	const strongLightness = get( strongColor, [ OKLCH, 'l' ] );
	const scaleStrongColor = getColorAtLightness( strongLightness );
	const strongContrast = getPerceptualContrastMagnitude(
		background,
		scaleStrongColor
	);
	if ( target >= strongContrast ) {
		return scaleStrongColor;
	}

	return solveWithBisect(
		getColorAtLightness,
		( color ) =>
			getPerceptualContrastMagnitude( background, color ) - target,
		get( weakColor, [ OKLCH, 'l' ] ),
		weakContrast - target,
		strongLightness,
		strongContrast - target
	);
}

const CHROMA_RETENTION_SAMPLES = 4;
const CHROMA_RETENTION_ITERATIONS = 8;

/**
 * Move a foreground from its preferred position toward its minimum until it
 * keeps the configured share of the highest chroma available in between.
 * Chroma along a single-hue lightness path rises to a cusp and then falls, so
 * the search returns the passing lightness closest to the preferred color.
 *
 * @param options                     Search inputs.
 * @param options.getColorAtLightness Color path indexed by OKLCH lightness.
 * @param options.minimumColor        Weakest allowed foreground.
 * @param options.preferredColor      Foreground at the preferred contrast.
 * @param options.share               Share of the highest chroma to keep.
 * @param options.minimumChroma       Highest chroma below which to do nothing.
 */
function findColorRetainingChroma( {
	getColorAtLightness,
	minimumColor,
	preferredColor,
	share,
	minimumChroma,
}: {
	getColorAtLightness: GetColorForLightness;
	minimumColor: PlainColorObject;
	preferredColor: PlainColorObject;
	share: number;
	minimumChroma: number;
} ) {
	const minimumLightness = get( minimumColor, [ OKLCH, 'l' ] );
	const preferredLightness = get( preferredColor, [ OKLCH, 'l' ] );
	if ( minimumLightness === preferredLightness ) {
		return preferredColor;
	}

	const getChroma = ( lightness: number ) =>
		get( getColorAtLightness( lightness ), [ OKLCH, 'c' ] ) || 0;
	// Index 0 is the preferred color; the last index is the minimum.
	const samples = Array.from(
		{ length: CHROMA_RETENTION_SAMPLES + 1 },
		( _, index ) => {
			const lightness =
				preferredLightness +
				( ( minimumLightness - preferredLightness ) * index ) /
					CHROMA_RETENTION_SAMPLES;
			return { lightness, chroma: getChroma( lightness ) };
		}
	);
	const highestChroma = Math.max(
		...samples.map( ( { chroma } ) => chroma )
	);
	const threshold = share * highestChroma;
	if ( highestChroma < minimumChroma || samples[ 0 ].chroma >= threshold ) {
		return preferredColor;
	}

	const passingIndex = samples.findIndex(
		( { chroma } ) => chroma >= threshold
	);
	let failingLightness = samples[ passingIndex - 1 ].lightness;
	let passingLightness = samples[ passingIndex ].lightness;
	for ( let i = 0; i < CHROMA_RETENTION_ITERATIONS; i++ ) {
		const lightness = ( failingLightness + passingLightness ) / 2;
		if ( getChroma( lightness ) >= threshold ) {
			passingLightness = lightness;
		} else {
			failingLightness = lightness;
		}
	}

	return getColorAtLightness( passingLightness );
}

/**
 * Correct a WCAG shortfall introduced by color serialization. Search only
 * toward the supplied strong color, then fall back to it if no sampled color
 * passes. The caller must still validate the returned color for warnings.
 *
 * @param options                     Serialization inputs.
 * @param options.color               Foreground before serialization.
 * @param options.getColorAtLightness Color path indexed by OKLCH lightness.
 * @param options.strongColor         Strongest allowed fallback.
 * @param options.references          Background colors to check together.
 * @param options.target              Unpadded WCAG contrast floor.
 */
function serializeColorMeetingContrast( {
	color,
	getColorAtLightness,
	strongColor,
	references,
	target,
}: {
	color: PlainColorObject;
	getColorAtLightness: GetColorForLightness;
	strongColor: PlainColorObject;
	references: readonly string[];
	target: number;
} ) {
	const serializedColor = getColorString( color );
	if ( meetsContrastFloor( serializedColor, references, target ) ) {
		return serializedColor;
	}

	const colorLightness = get( color, [ OKLCH, 'l' ] );
	const strongLightness = get( strongColor, [ OKLCH, 'l' ] );
	const direction = Math.sign( strongLightness - colorLightness );
	const maximumOffset = Math.abs( strongLightness - colorLightness );

	for ( let offset = 0.00025; offset < maximumOffset; offset += 0.00025 ) {
		const strengthened = getColorString(
			getColorAtLightness( colorLightness + direction * offset )
		);
		if ( meetsContrastFloor( strengthened, references, target ) ) {
			return strengthened;
		}
	}

	return getColorString( strongColor );
}

/**
 * Restore the preferred FGS4-to-FGS5 APCA gap after serialization, without
 * moving FGS4. Only extend FGS5 when the endpoint can meet both the gap and
 * WCAG floor; otherwise retain the already compressed interaction color.
 *
 * @param options                     Serialization inputs.
 * @param options.background          Fixed background for APCA comparisons.
 * @param options.normalColor         Serialized FGS4.
 * @param options.strongColor         Serialized FGS5, already checked for WCAG.
 * @param options.strongEndpoint      Endpoint allowed by the foreground path.
 * @param options.getColorAtLightness Color path indexed by OKLCH lightness.
 * @param options.references          Background colors to check together.
 * @param options.wcagTarget          Unpadded WCAG contrast floor.
 * @param options.perceptualTarget    Preferred APCA gap in Lc.
 */
function serializeColorMeetingPerceptualInterval( {
	background,
	normalColor,
	strongColor,
	strongEndpoint,
	getColorAtLightness,
	references,
	wcagTarget,
	perceptualTarget,
}: {
	background: PlainColorObject;
	normalColor: string;
	strongColor: string;
	strongEndpoint: PlainColorObject;
	getColorAtLightness: GetColorForLightness;
	references: readonly string[];
	wcagTarget: number;
	perceptualTarget: number;
} ) {
	const normalContrast = getPerceptualContrastMagnitude(
		background,
		normalColor
	);
	const requiredStrongContrast = normalContrast + perceptualTarget;
	const strongContrast = getPerceptualContrastMagnitude(
		background,
		strongColor
	);
	if ( strongContrast >= requiredStrongContrast ) {
		return strongColor;
	}

	const serializedEndpoint = getColorString( strongEndpoint );
	if (
		getPerceptualContrastMagnitude( background, serializedEndpoint ) <
			requiredStrongContrast ||
		! meetsContrastFloor( serializedEndpoint, references, wcagTarget )
	) {
		return strongColor;
	}

	const strongLightness = get( clampSerializedColorToGamut( strongColor ), [
		OKLCH,
		'l',
	] );
	const endpointLightness = get( strongEndpoint, [ OKLCH, 'l' ] );
	const direction = Math.sign( endpointLightness - strongLightness );
	if ( direction === 0 ) {
		return strongColor;
	}
	const maximumOffset = Math.abs( endpointLightness - strongLightness );

	for ( let offset = 0.00025; offset <= maximumOffset; offset += 0.00025 ) {
		const strengthened = getColorString(
			getColorAtLightness( strongLightness + direction * offset )
		);
		if (
			getPerceptualContrastMagnitude( background, strengthened ) >=
				requiredStrongContrast &&
			meetsContrastFloor( strengthened, references, wcagTarget )
		) {
			return strengthened;
		}
	}

	return serializedEndpoint;
}

/**
 * Rebuild the foreground part of an otherwise complete ramp. APCA positions
 * the intermediate steps within the available contrast range. WCAG floors
 * take priority across the configured surfaces; unresolved failures warn.
 *
 * @param ramp           Ramp whose foreground steps will be rebuilt.
 * @param backgroundRamp Background ramp on which the colors will appear.
 * @param config         Foreground scale anchors, targets, and constraints.
 * @param artDirection   Whether the hue shifts with lightness.
 */
export function buildForegroundScale(
	ramp: BaseRampResult,
	backgroundRamp: BaseRampResult,
	config: ForegroundScaleConfig,
	artDirection = false
): RampResult {
	// APCA resolves sRGB by name, even for color objects.
	ColorSpace.register( sRGB );
	const seed = clampSerializedColorToGamut( ramp.ramp[ config.seed ] );
	const getColorAtLightness = createColorForLightness(
		seed,
		config,
		artDirection
	);
	// Parse and convert this once. APCA evaluates it for every intermediate
	// foreground candidate.
	const displayBackground = to(
		clampSerializedColorToGamut(
			backgroundRamp.ramp[ config.perceptualReference ]
		),
		sRGB
	);
	const steps = Object.fromEntries(
		config.steps.map( ( step ) => [ step.name, step ] )
	) as Record<
		ForegroundRampStep,
		ForegroundScaleConfig[ 'steps' ][ number ]
	>;
	const references = Object.fromEntries(
		config.steps.map( ( step ) => [
			step.name,
			getConstraintReferences( step, ramp, backgroundRamp ),
		] )
	) as Record< ForegroundRampStep, string[] >;
	const strongStep = steps.fgSurface5;
	const strongEndpoint = getColorAtLightness(
		ramp.direction === 'lighter' ? 1 : 0
	);
	const colors = new Map< ForegroundRampStep, PlainColorObject >();

	for ( const step of config.steps.filter(
		( stepConfig ) => stepConfig.preserveAnchor === true
	) ) {
		const currentColor = clampSerializedColorToGamut(
			ramp.ramp[ step.name ]
		);
		colors.set(
			step.name,
			meetsContrastTarget(
				currentColor,
				references[ step.name ],
				step.contrast.target
			)
				? currentColor
				: findColorAtContrastTarget( {
						getColorAtLightness: ( lightness ) =>
							getChromaPreservingColorForLightness(
								currentColor,
								lightness
							),
						weakColor: currentColor,
						strongColor: strongEndpoint,
						references: references[ step.name ],
						target: step.contrast.target,
					} )
		);
	}

	const fgSurface2 = colors.get( 'fgSurface2' )!;
	const fgSurface3 = findColorAtContrastTarget( {
		getColorAtLightness,
		weakColor: getColorAtLightness( get( fgSurface2, [ OKLCH, 'l' ] ) ),
		strongColor: strongEndpoint,
		references: references.fgSurface3,
		target: steps.fgSurface3.contrast.target,
	} );
	const fgSurface3Contrast = getPerceptualContrastMagnitude(
		displayBackground,
		fgSurface3
	);
	const minimumFgSurface4 = findColorAtContrastTarget( {
		getColorAtLightness,
		weakColor: fgSurface3,
		strongColor: strongEndpoint,
		references: references.fgSurface4,
		target: steps.fgSurface4.contrast.target,
	} );
	const minimumFgSurface4Contrast = getPerceptualContrastMagnitude(
		displayBackground,
		minimumFgSurface4
	);
	const maximumStrongContrast = getPerceptualContrastMagnitude(
		displayBackground,
		strongEndpoint
	);
	const {
		normalContrast: preferredNormalContrast,
		endpointReserve,
		weakToNormal,
		normalToActive,
	} = config.perceptualTargets;
	const weakToNormalTarget =
		weakToNormal + PERCEPTUAL_INTERVAL_SERIALIZATION_TOPUP;
	const normalToActiveTarget =
		normalToActive + PERCEPTUAL_INTERVAL_SERIALIZATION_TOPUP;
	const minimumNormalContrast = Math.max(
		minimumFgSurface4Contrast,
		fgSurface3Contrast + weakToNormalTarget
	);
	const preferredActiveContrast = Math.max(
		fgSurface3Contrast,
		maximumStrongContrast - endpointReserve
	);
	const maximumPreferredNormalContrast =
		preferredActiveContrast - normalToActiveTarget;
	const maximumAbsoluteNormalContrast =
		maximumStrongContrast - normalToActiveTarget;
	let requestedNormalContrast: number;
	if ( minimumNormalContrast <= maximumPreferredNormalContrast ) {
		requestedNormalContrast = Math.max(
			minimumNormalContrast,
			Math.min( preferredNormalContrast, maximumPreferredNormalContrast )
		);
	} else if ( minimumNormalContrast <= maximumAbsoluteNormalContrast ) {
		// Spend the endpoint reserve only when the semantic intervals need it.
		requestedNormalContrast = minimumNormalContrast;
	} else {
		// Both preferred intervals do not fit. Keep FGS4 at its WCAG floor so
		// every remaining bit of perceptual range belongs to FGS5.
		requestedNormalContrast = Math.min(
			maximumStrongContrast,
			minimumFgSurface4Contrast
		);
	}
	let normalColor = findColorAtPerceptualContrast( {
		background: displayBackground,
		getColorAtLightness,
		weakColor: minimumFgSurface4,
		strongColor: strongEndpoint,
		target: requestedNormalContrast,
	} );
	if ( requestedNormalContrast > minimumNormalContrast ) {
		normalColor = findColorRetainingChroma( {
			getColorAtLightness,
			minimumColor: findColorAtPerceptualContrast( {
				background: displayBackground,
				getColorAtLightness,
				weakColor: minimumFgSurface4,
				strongColor: strongEndpoint,
				target: minimumNormalContrast,
			} ),
			preferredColor: normalColor,
			...config.perceptualTargets.chromaRetention,
		} );
	}
	if (
		! meetsContrastTarget(
			normalColor,
			references.fgSurface4,
			steps.fgSurface4.contrast.target
		)
	) {
		normalColor = findColorAtContrastTarget( {
			getColorAtLightness,
			weakColor: normalColor,
			strongColor: strongEndpoint,
			references: references.fgSurface4,
			target: steps.fgSurface4.contrast.target,
		} );
	}
	const normalContrast = getPerceptualContrastMagnitude(
		displayBackground,
		normalColor
	);
	const requestedStrongContrast = Math.min(
		maximumStrongContrast,
		Math.max(
			normalContrast + normalToActiveTarget,
			preferredActiveContrast
		)
	);
	let strongColor = findColorAtPerceptualContrast( {
		background: displayBackground,
		getColorAtLightness,
		weakColor: normalColor,
		strongColor: strongEndpoint,
		target: requestedStrongContrast,
	} );
	if (
		! meetsContrastTarget(
			strongColor,
			references.fgSurface5,
			strongStep.contrast.target
		)
	) {
		strongColor = findColorAtContrastTarget( {
			getColorAtLightness,
			weakColor: strongColor,
			strongColor: strongEndpoint,
			references: references.fgSurface5,
			target: strongStep.contrast.target,
		} );
	}

	colors.set( 'fgSurface3', fgSurface3 );
	colors.set( 'fgSurface4', normalColor );
	colors.set( 'fgSurface5', strongColor );

	const nextRamp = { ...ramp.ramp } as Ramp;
	for ( const step of config.steps ) {
		const color = colors.get( step.name )!;
		nextRamp[ step.name ] = serializeColorMeetingContrast( {
			color,
			getColorAtLightness:
				step.preserveAnchor && step !== strongStep
					? ( lightness ) =>
							getChromaPreservingColorForLightness(
								color,
								lightness
							)
					: getColorAtLightness,
			strongColor,
			references: references[ step.name ],
			target: step.contrast.target,
		} );
	}
	nextRamp.fgSurface5 = serializeColorMeetingPerceptualInterval( {
		background: displayBackground,
		normalColor: nextRamp.fgSurface4,
		strongColor: nextRamp.fgSurface5,
		strongEndpoint,
		getColorAtLightness,
		references: references.fgSurface5,
		wcagTarget: strongStep.contrast.target,
		perceptualTarget: normalToActive,
	} );

	const foregroundStepNames = new Set< keyof Ramp >(
		config.steps.map( ( { name } ) => name )
	);
	const warnings = ( ramp.warnings ?? [] ).filter(
		( step ) => ! foregroundStepNames.has( step )
	);
	for ( const step of config.steps ) {
		if (
			! meetsContrastFloor(
				nextRamp[ step.name ]!,
				references[ step.name ],
				step.contrast.target
			)
		) {
			warnings.push( step.name );
		}
	}

	return {
		...ramp,
		ramp: nextRamp,
		warnings: warnings.length > 0 ? warnings : undefined,
	};
}
