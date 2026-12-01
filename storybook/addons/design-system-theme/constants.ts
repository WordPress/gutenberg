export const LIGHT_THEME_COLORS = {
	primary: '#3858e9',
	background: '#fcfcfc',
} as const;

export const DARK_THEME_COLORS = {
	primary: LIGHT_THEME_COLORS.primary,
	background: '#1e1e1e',
} as const;

export type ColorTheme = 'light' | 'dark' | 'custom';

const isHexColor = ( value: unknown ): value is string =>
	typeof value === 'string' && /^#[\da-f]{6}$/i.test( value );

export function normalizeColorTheme( value: unknown ): ColorTheme {
	return value === 'dark' || value === 'custom' ? value : 'light';
}

export function getCustomThemeColors( primary: unknown, background: unknown ) {
	return {
		primary: isHexColor( primary ) ? primary : LIGHT_THEME_COLORS.primary,
		background: isHexColor( background )
			? background
			: LIGHT_THEME_COLORS.background,
	};
}

/**
 * The `ThemeProvider` contrast levels. The manager is a separate pre-built
 * bundle and can't import `@wordpress/theme`; the `contrast` prop type checks
 * the decorator's use of these values.
 */
export const CONTRAST_LEVELS = [ 'less', 'standard', 'more' ] as const;

export type ContrastLevel = ( typeof CONTRAST_LEVELS )[ number ];

/**
 * Parses the contrast global, which arrives as a string from the URL.
 *
 * @param value The raw global value.
 * @return A known contrast level, or `standard`.
 */
export function normalizeContrast( value: unknown ): ContrastLevel {
	return CONTRAST_LEVELS.includes( value as ContrastLevel )
		? ( value as ContrastLevel )
		: 'standard';
}
