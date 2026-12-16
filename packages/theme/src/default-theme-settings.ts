import { DEFAULT_SEED_COLORS } from './color-ramps/lib/constants.ts';
import type { CornerRadiusPreset, CursorControl } from './types.ts';

/**
 * The value that `ThemeProvider` uses for each setting that is neither set nor
 * inherited. To reset a setting in a nested provider, pass its value from this
 * object:
 *
 * ```jsx
 * <ThemeProvider
 * 	color={ { background: DEFAULT_THEME_SETTINGS.color.background } }
 * />
 * ```
 *
 * WordPress 7.3 and Gutenberg 24.7 add this export to `wp.theme`. Code that
 * can run on older versions gets `undefined` there, so it must read the export
 * with a fallback. This includes bundled packages such as
 * `@wordpress/admin-ui`. See "Resetting a setting to its default" in the
 * README.
 *
 * @since 7.3.0 Introduced in WordPress core.
 */
export const DEFAULT_THEME_SETTINGS: {
	readonly color: {
		readonly primary: string;
		readonly background: string;
	};
	readonly cursor: {
		readonly control: CursorControl;
	};
	readonly cornerRadius: CornerRadiusPreset;
} = Object.freeze( {
	color: Object.freeze( {
		primary: DEFAULT_SEED_COLORS.primary,
		background: DEFAULT_SEED_COLORS.background,
	} ),
	cursor: Object.freeze( { control: 'pointer' as const } ),
	cornerRadius: 'subtle' as const,
} );
