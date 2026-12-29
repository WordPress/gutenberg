import { __, _x } from '@wordpress/i18n';

/**
 * An aspect ratio preset with a human-readable label.
 */
export interface AspectRatioPreset {
	/** Display label (e.g., "Square - 1:1"). */
	label: string;
	/**
	 * The aspect ratio value (width / height). 0 = free,
	 * `ORIGINAL_ASPECT_RATIO` = the image's own ratio.
	 */
	value: number;
}

/**
 * Sentinel value for "Original" aspect ratio — resolved at runtime
 * to the image's natural width / height.
 */
export const ORIGINAL_ASPECT_RATIO = -1;

/**
 * The presets the editor offers by default. They live here rather than
 * in the image editor package, because which ratios to offer, and what
 * to call them, is a product choice. The package takes a plain number.
 *
 * The fixed ratios copy the names and the order of the block editor's
 * defaults in `lib/theme.json`, which a caller inside the editor passes
 * instead of these.
 */
export const DEFAULT_ASPECT_RATIOS: AspectRatioPreset[] = [
	{ label: __( 'Free' ), value: 0 },
	{ label: __( 'Original' ), value: ORIGINAL_ASPECT_RATIO },
	{ label: _x( 'Square - 1:1', 'Aspect ratio name' ), value: 1 },
	{ label: _x( 'Standard - 4:3', 'Aspect ratio name' ), value: 4 / 3 },
	{ label: _x( 'Portrait - 3:4', 'Aspect ratio name' ), value: 3 / 4 },
	{ label: _x( 'Classic - 3:2', 'Aspect ratio name' ), value: 3 / 2 },
	{
		label: _x( 'Classic Portrait - 2:3', 'Aspect ratio name' ),
		value: 2 / 3,
	},
	{ label: _x( 'Wide - 16:9', 'Aspect ratio name' ), value: 16 / 9 },
	{ label: _x( 'Tall - 9:16', 'Aspect ratio name' ), value: 9 / 16 },
];

/**
 * Splits presets into the groups the aspect ratio lists show them in. The
 * first group has no label: it holds the presets with no orientation, which
 * are "Free", "Original" and the square ratios.
 *
 * @param presets The presets to group.
 * @return The groups, in the order they are listed.
 */
export function groupAspectRatioPresets( presets: AspectRatioPreset[] ): {
	label?: string;
	presets: AspectRatioPreset[];
}[] {
	const isLandscape = ( { value }: AspectRatioPreset ) => value > 1;
	const isPortrait = ( { value }: AspectRatioPreset ) =>
		value > 0 && value < 1;

	return [
		{
			presets: presets.filter(
				( preset ) => ! isLandscape( preset ) && ! isPortrait( preset )
			),
		},
		{ label: __( 'Landscape' ), presets: presets.filter( isLandscape ) },
		{ label: __( 'Portrait' ), presets: presets.filter( isPortrait ) },
	];
}
