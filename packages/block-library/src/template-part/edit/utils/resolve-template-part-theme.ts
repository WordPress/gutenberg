interface CurrentTheme {
	stylesheet?: string;
	template?: string;
}

/**
 * Resolves the theme a template part belongs to.
 *
 * A child theme inherits its parent's template part files, but WordPress namespaces every template part under the active stylesheet, so an inherited part is identified by the child theme's slug. A `theme` attribute naming the parent theme therefore refers to a part of the active theme, and resolves to the active stylesheet.
 *
 * @param theme        The template part's `theme` attribute, if it has one.
 * @param currentTheme The active theme.
 * @return The theme the template part belongs to.
 */
export function resolveTemplatePartTheme(
	theme?: string,
	currentTheme?: CurrentTheme
): string | undefined {
	if ( ! currentTheme ) {
		return theme;
	}

	if ( ! theme || theme === currentTheme.template ) {
		return currentTheme.stylesheet;
	}

	return theme;
}
