<?php
/**
 * Block bindings additions for WordPress 7.3.
 *
 * @since 7.3.0
 * @package gutenberg
 * @subpackage Block Bindings
 */

// The following filter can be removed once the minimum required WordPress version is 7.3 or newer.
add_filter(
	'block_bindings_supported_attributes_core/media-text',
	/**
	 * Adds the Media & Text block's media attributes to those supported by block bindings.
	 *
	 * @param mixed $supported_attributes The block's attributes that are supported by block bindings.
	 * @return mixed The supported attributes, including the media attributes.
	 */
	function ( $supported_attributes ) {
		if ( ! is_array( $supported_attributes ) ) {
			return $supported_attributes;
		}
		foreach ( array( 'mediaId', 'mediaUrl', 'mediaAlt', 'mediaType' ) as $attribute ) {
			if ( ! in_array( $attribute, $supported_attributes, true ) ) {
				$supported_attributes[] = $attribute;
			}
		}
		return $supported_attributes;
	}
);
