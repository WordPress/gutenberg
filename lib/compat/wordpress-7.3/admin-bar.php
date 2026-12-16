<?php
/**
 * Admin bar compatibility for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Matches the admin bar to the site editor sidebar in each admin color scheme.
 *
 * The site editor sidebar takes its color from the scheme's design system
 * tokens, which https://github.com/WordPress/gutenberg/pull/87673 made darker
 * for Modern, Fresh and Midnight. Core's admin bar keeps the old colors until
 * https://github.com/WordPress/wordpress-develop/pull/16348 lands, so the two
 * no longer meet seamlessly. Each value below is the scheme's
 * `--wpds-color-background-surface-neutral-weak`, the color of the sidebar.
 *
 * Only the site editor is affected: it is the only screen where the admin bar
 * sits next to the sidebar. Covers both the site editor and the extensible
 * site editor (`site-editor-v2`).
 *
 * Remove once the plugin requires WordPress 7.3.
 */
function gutenberg_admin_bar_site_editor_scheme_colors(): void {
	$css = <<<CSS
		body:is(.site-editor-php, .site-editor-v2).admin-color-modern #wpadminbar {
			background: #070a09;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-fresh #wpadminbar {
			background: #070b0d;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-midnight #wpadminbar {
			background: #06080a;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-ectoplasm #wpadminbar {
			background: #523f6d;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-blue #wpadminbar {
			background: #215177;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-coffee #wpadminbar {
			background: #574b42;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-light #wpadminbar {
			background: #e1e5e4;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-ocean #wpadminbar {
			background: #375158;
		}
		body:is(.site-editor-php, .site-editor-v2).admin-color-sunrise #wpadminbar {
			background: #892e2b;
		}
CSS;
	wp_add_inline_style( 'admin-bar', $css );
}
add_action( 'admin_bar_init', 'gutenberg_admin_bar_site_editor_scheme_colors' );
