<?php
/**
 * Script loader changes for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Adds the translated list item separator to the `wp-i18n` locale data.
 *
 * `wp.i18n.formatList()` joins list items with this separator when
 * `Intl.ListFormat` has no data for the current locale. WordPress does not
 * load translations for `wp-i18n` itself, so the separator is set after the
 * script, in the same way as the text direction.
 *
 * @param WP_Scripts $scripts WP_Scripts object.
 */
function gutenberg_add_list_item_separator_to_i18n( WP_Scripts $scripts ): void {
	$locale_data = array(
		', ' => array( wp_get_list_item_separator() ),
	);
	$scripts->add_inline_script(
		'wp-i18n',
		sprintf( 'wp.i18n.setLocaleData( %s );', wp_json_encode( $locale_data, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES ) ),
		'after'
	);
}
add_action( 'wp_default_scripts', 'gutenberg_add_list_item_separator_to_i18n', 20 );
