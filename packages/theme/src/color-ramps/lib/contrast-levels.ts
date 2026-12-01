import {
	BG_RAMP_CONFIG,
	ACCENT_RAMP_CONFIG,
	PRIMARY_RAMP_CONFIGS,
} from './ramp-configs.ts';
import type {
	Ramp,
	RampConfig,
	RampDirection,
	RampStepConfig,
} from './types.ts';

/**
 * The contrast levels a theme can be built at. `standard` is the shipped
 * ramp config, unchanged.
 */
export const CONTRAST_LEVELS = [ 'less', 'standard', 'more' ] as const;

export type ContrastLevel = ( typeof CONTRAST_LEVELS )[ number ];

/**
 * Returns the level when it is a known contrast level, otherwise `standard`.
 *
 * @param level The requested contrast level.
 * @return A known contrast level.
 */
export function normalizeContrastLevel( level: unknown ): ContrastLevel {
	return CONTRAST_LEVELS.includes( level as ContrastLevel )
		? ( level as ContrastLevel )
		: 'standard';
}

/**
 * A step's target at a level: a contrast ratio, or `'pure'` for black or
 * white.
 */
type LevelTarget = number | 'pure';

type LevelTable = Partial<
	Record< keyof Ramp, Partial< Record< 'less' | 'more', LevelTarget > > >
>;

/**
 * Contrast targets per step at each level, replacing the step's standard
 * target. Surfaces are measured against the page (`surface2`); strokes and
 * text against the raised surface (`surface3`). A step without a value at a
 * level keeps its standard config.
 *
 * `more` moves every role as far again from `standard` as an intermediate
 * level would (more = intermediate² ÷ standard), so the step up is visible.
 */
const BG_TABLE: LevelTable = {
	// Surfaces.
	surface1: { less: 1.04, more: 1.14 },
	surface3: { less: 1.04, more: 1.14 },
	surface4: { less: 1.08, more: 1.29 }, // Hover fill.
	surface5: { less: 1.14, more: 1.52 }, // Disabled fill.
	surface6: { less: 1.3, more: 2.06 },
	// Strokes.
	stroke1: { less: 1.05, more: 1.65 }, // Weak separators.
	stroke2: { less: 1.1, more: 3.6 }, // Separators, card borders.
	stroke3: { less: 1.2, more: 6.1 }, // Field edges.
	// Text.
	fgSurface1: { less: 1.8, more: 4.5 },
	fgSurface2: { less: 2.6, more: 6 }, // Disabled text.
	fgSurface3: { less: 4.5, more: 11.3 }, // Weak text keeps WCAG AA.
	fgSurface4: { less: 9, more: 'pure' }, // Body text.
	// The neutral fill follows body text above standard and holds below it.
	bgFillInverted2: { more: 'pure' },
	// Labels on fills hold their standard contrast below standard.
	fgFill: { more: 7 }, // The mid-grey fill can't carry more.
	fgFillInverted: { more: 10.9 },
	fgFillDark: { more: 10.9 },
};

const ACCENT_TABLE: LevelTable = {
	...BG_TABLE,
	stroke1: { less: 1.1, more: 4.05 }, // Notice and brand surface borders.
	stroke3: { less: 3, more: 4.5 }, // Focus ring: at least 3:1 at every level.
	fgSurface3: { less: 4.5, more: 11.3 }, // Brand text and links.
	fgSurface4: { less: 7, more: 14.3 },
	bgFillInverted2: {},
	fgFill: { more: 10.9 },
};

/**
 * On dark pages white is the ceiling, so body text stops near 16.7:1. At
 * `more`, weak and brand text are capped below it so they still read as a
 * different tier: 9.4 against the raised surface is about 11:1 against the
 * page. Accent strong text is capped at 12.
 */
const DARK_PAGE_CAPS: Partial< Record< keyof Ramp, number > > = {
	fgSurface3: 9.4,
	fgSurface4: 12,
};

/**
 * Contrast of the strongest stroke with the field edge. It steps up less at
 * `more`, where the field edge is already strong; on dark pages it can still
 * run out of room, so it never adjusts the seed.
 */
const STROKE4_TARGETS: Record< ContrastLevel, { bg: number; accent: number } > =
	{
		less: { bg: 1.3, accent: 1.3 },
		standard: { bg: 1.5, accent: 1.5 },
		more: { bg: 1.35, accent: 1.15 },
	};

const SURFACE_STEPS: readonly ( keyof Ramp )[] = [
	'surface1',
	'surface3',
	'surface4',
	'surface5',
	'surface6',
];
const FILL_TEXT_STEPS: readonly ( keyof Ramp )[] = [
	'fgFill',
	'fgFillInverted',
	'fgFillDark',
];

function pureEndpoint( direction: RampDirection ) {
	return direction === 'lighter' ? 1 : 0;
}

function withTarget(
	step: RampStepConfig,
	target: number,
	extra: Partial< RampStepConfig > = {},
	contrast: Partial< RampStepConfig[ 'contrast' ] > = {}
): RampStepConfig {
	return {
		...step,
		...extra,
		contrast: { ...step.contrast, target, ...contrast },
	};
}

function levelStepConfig(
	name: keyof Ramp,
	step: RampStepConfig,
	target: LevelTarget,
	level: Exclude< ContrastLevel, 'standard' >,
	isAccent: boolean,
	direction: RampDirection
): RampStepConfig {
	if ( SURFACE_STEPS.includes( name ) ) {
		return withTarget( step, target as number );
	}

	if ( name.startsWith( 'stroke' ) ) {
		// Strokes are measured against the raised surface at every other
		// level, rather than as steps back from the field edge, so each
		// stroke gets its own value.
		return {
			...step,
			sameAsIfPossible:
				// The focus ring still prefers to match brand text.
				isAccent && name === 'stroke3' && level === 'more'
					? 'fgSurface3'
					: undefined,
			contrast: {
				reference: 'surface3',
				followDirection: 'main',
				target: target as number,
				// Keep minimums against other surfaces, like the primary ramp's
				// against the weakest neutral surface.
				additionalReferences: step.contrast.additionalReferences,
			},
		};
	}

	if ( target === 'pure' ) {
		return withTarget( step, 7, { lightness: pureEndpoint } );
	}

	if ( FILL_TEXT_STEPS.includes( name ) ) {
		// Keep the standard lightness preference and raise the minimum. The
		// neutral fill labels can run out of room on dark pages, which must
		// not move the page itself.
		return withTarget(
			step,
			target,
			{},
			isAccent ? {} : { skipSeedAdjustment: true }
		);
	}

	const cap = DARK_PAGE_CAPS[ name ];
	if (
		level === 'more' &&
		direction === 'lighter' &&
		cap !== undefined &&
		( name === 'fgSurface3' || isAccent )
	) {
		return withTarget( step, Math.min( target, cap ), {
			lightness: undefined,
		} );
	}

	if ( level === 'more' ) {
		// Never weaker than the standard lightness preference.
		return withTarget( step, target );
	}

	// Below standard the target is the color: drop the lightness preference
	// so the step lands on it.
	return withTarget( step, target, {
		lightness: undefined,
		sameAsIfPossible: undefined,
	} );
}

const configCache = new Map< string, RampConfig >();

/**
 * Returns the ramp config for a contrast level. At `standard` the shipped
 * config is returned unchanged. Results are memoized, so object identity is
 * stable for each combination of arguments.
 *
 * @param kind      Whether the config is for the background, the primary
 *                  ramp, or another accent ramp.
 * @param level     The contrast level.
 * @param direction The background ramp's main direction: `lighter` for a dark
 *                  page.
 * @return The ramp config.
 */
export function getRampConfig(
	kind: 'bg' | 'primary' | 'accent',
	level: ContrastLevel,
	direction: RampDirection
): RampConfig {
	const base = {
		bg: BG_RAMP_CONFIG,
		primary: PRIMARY_RAMP_CONFIGS[ direction ],
		accent: ACCENT_RAMP_CONFIG,
	}[ kind ];
	if ( level === 'standard' ) {
		return base;
	}
	const key = `${ kind }:${ level }:${ direction }`;
	const cached = configCache.get( key );
	if ( cached ) {
		return cached;
	}

	const isAccent = kind !== 'bg';
	const table = isAccent ? ACCENT_TABLE : BG_TABLE;
	const config: RampConfig = { ...base };
	for ( const [ name, targets ] of Object.entries( table ) as [
		keyof Ramp,
		Partial< Record< 'less' | 'more', LevelTarget > >,
	][] ) {
		const target = targets[ level ];
		if ( target !== undefined ) {
			config[ name ] = levelStepConfig(
				name,
				base[ name ],
				target,
				level,
				isAccent,
				direction
			);
		}
	}
	config.stroke4 = withTarget(
		config.stroke4,
		STROKE4_TARGETS[ level ][ isAccent ? 'accent' : 'bg' ],
		{},
		{ skipSeedAdjustment: true }
	);

	configCache.set( key, config );
	return config;
}

/**
 * Returns a copy of the config where no step adjusts the seed, and the label
 * on the fill keeps its standard config. Used at `more` when adjusting the
 * seed for its label would pull an accent fill towards the page.
 *
 * @param config   The accent ramp config at a level.
 * @param standard The ramp's config at `standard`.
 * @return The config with the seed held.
 */
export function holdSeed(
	config: RampConfig,
	standard: RampConfig
): RampConfig {
	const held = Object.fromEntries(
		Object.entries( config ).map( ( [ name, step ] ) => [
			name,
			withTarget(
				step,
				step.contrast.target,
				{},
				{ skipSeedAdjustment: true }
			),
		] )
	) as RampConfig;
	held.fgFill = withTarget(
		standard.fgFill,
		standard.fgFill.contrast.target,
		{},
		{ skipSeedAdjustment: true }
	);
	return held;
}

/**
 * Returns a copy of the config where the label on the fill prefers a light
 * color, which darkens a mid-tone fill rather than lightening it.
 *
 * @param config The accent ramp config at a level.
 * @return The config with a light fill label.
 */
export function withLightFillLabel( config: RampConfig ): RampConfig {
	return {
		...config,
		fgFill: {
			...config.fgFill,
			contrast: { ...config.fgFill.contrast, followDirection: 'lighter' },
		},
	};
}
