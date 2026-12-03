import { DEFAULT_SEED_COLORS } from './color-ramps/lib/constants.ts';
import type { CornerRadiusPreset, CursorControl } from './types.ts';

/**
 * The value that `ThemeProvider` uses for each setting when neither the
 * provider nor a parent provider sets it. Together they make a light theme.
 *
 * A nested provider inherits every setting that it omits. To reset a setting
 * to its default inside a provider that overrides it, pass the default value:
 *
 * ```jsx
 * <ThemeProvider color={ { background: '#1e1e1e' } }>
 * 	<ThemeProvider
 * 		color={ { background: DEFAULT_THEME_SETTINGS.color.background } }
 * 	>
 * 		{ children }
 * 	</ThemeProvider>
 * </ThemeProvider>
 * ```
 *
 * WordPress 7.3 and Gutenberg 24.7 add this export to the WordPress copy of
 * this package (`wp.theme`). A script that uses `wp.theme` and supports older
 * versions gets `undefined` there. Read it with optional chaining, and add a
 * fallback value:
 *
 * ```js
 * const background =
 * 	DEFAULT_THEME_SETTINGS?.color.background ?? '#fcfcfc';
 * ```
 *
 * Without the fallback, the setting is `undefined` and the provider inherits
 * it from its parent.
 *
 * The object is frozen, because every script on the page shares it.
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
