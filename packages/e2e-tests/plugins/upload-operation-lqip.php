<?php
/**
 * Plugin Name: Gutenberg Test Plugin: Upload Operation LQIP
 * Plugin URI: https://github.com/WordPress/gutenberg
 * Author: Gutenberg Team
 *
 * A consumer of the upload operation API, written the way a plugin would
 * write it: it registers a step that runs before `core/upload`, generates a
 * CSS-gradient low-quality image placeholder (LQIP) from the image in the
 * browser, and hands it to the server as a field of the upload request. The
 * server keeps it as post meta and exposes it on the attachment in the REST
 * API. Alongside the integer it also sends the dominant colour it worked
 * out on the way, mirroring the Performance plugin, which stores both: the
 * hex colour always, the LQIP integer only for opaque images.
 *
 * The client value is stored as sent; there is exactly one authoritative
 * write. A real plugin such as WordPress Performance, which generates the
 * same placeholder server-side, would skip its own generation when a client
 * value is already present. That is the design a production plugin would
 * follow; this test plugin deliberately does not implement the server-side
 * generation. It does implement the rendering half, so the stored values
 * are visible on the front end: attachment images get the placeholder as
 * inline custom properties and the stylesheet that decodes them.
 *
 * @package gutenberg-test-upload-operation-lqip
 */

/**
 * Accepts the values the client generated as fields of the media endpoint.
 */
function gutenberg_test_upload_operation_lqip_register_field() {
	// The dominant colour, accepted exactly as the sibling
	// upload-operation-dominant-color test plugin accepts it.
	register_rest_field(
		'attachment',
		'dominant_color',
		array(
			'get_callback'    => static function ( $attachment ) {
				$color = get_post_meta( $attachment['id'], 'dominant_color', true );
				return is_string( $color ) && '' !== $color ? $color : null;
			},
			'update_callback' => static function ( $value, $attachment ) {
				if ( ! is_string( $value ) || ! preg_match( '/^#[0-9a-f]{6}$/', $value ) ) {
					return new WP_Error(
						'rest_invalid_dominant_color',
						'The dominant color must be a lowercase hex color, like #00ff00.',
						array( 'status' => 400 )
					);
				}
				update_post_meta( $attachment->ID, 'dominant_color', $value );
				return true;
			},
			'schema'          => array(
				'description' => 'Dominant color of the image, worked out in the browser before upload.',
				'type'        => array( 'string', 'null' ),
				'context'     => array( 'view', 'edit' ),
			),
		)
	);

	register_rest_field(
		'attachment',
		'lqip',
		array(
			'get_callback'    => static function ( $attachment ) {
				$lqip = get_post_meta( $attachment['id'], 'lqip', true );
				return '' === $lqip || false === $lqip ? null : (int) $lqip;
			},
			'update_callback' => static function ( $value, $attachment ) {
				// The value travels as a FormData field of the create
				// request, so it usually arrives as an integer string
				// rather than an integer.
				if ( is_string( $value ) && preg_match( '/^-?\d+$/', $value ) ) {
					$value = (int) $value;
				}
				if ( ! is_int( $value ) || $value < -524288 || $value > 524287 ) {
					return new WP_Error(
						'rest_invalid_lqip',
						'The LQIP must be an integer between -524288 and 524287.',
						array( 'status' => 400 )
					);
				}
				update_post_meta( $attachment->ID, 'lqip', $value );
				return true;
			},
			'schema'          => array(
				'description' => 'CSS-gradient low-quality image placeholder (LQIP) generated in browser.',
				'type'        => array( 'integer', 'null' ),
				'context'     => array( 'view', 'edit' ),
			),
		)
	);
}

add_action( 'rest_api_init', 'gutenberg_test_upload_operation_lqip_register_field' );

/**
 * Registers the upload operation in the editor.
 */
function gutenberg_test_upload_operation_lqip_enqueue_script() {
	wp_enqueue_script(
		'gutenberg-test-upload-operation-lqip',
		plugins_url( 'upload-operation-lqip/index.js', __FILE__ ),
		array( 'wp-upload-media', 'wp-i18n' ),
		filemtime( plugin_dir_path( __FILE__ ) . 'upload-operation-lqip/index.js' ),
		true
	);
}

add_action( 'enqueue_block_editor_assets', 'gutenberg_test_upload_operation_lqip_enqueue_script' );

/**
 * Adds the stored placeholder values to attachment image attributes, so
 * the front-end stylesheet can paint the gradient behind the image.
 *
 * The stored values were validated when they were accepted; they are
 * validated again here before being printed into an attribute.
 *
 * @param array   $attr       Image attributes.
 * @param WP_Post $attachment Attachment post.
 * @return array Image attributes with the placeholder style added.
 */
function gutenberg_test_upload_operation_lqip_image_attributes( $attr, $attachment ) {
	$style = '';

	$lqip = get_post_meta( $attachment->ID, 'lqip', true );
	if ( is_numeric( $lqip ) ) {
		$lqip = (int) $lqip;
		if ( $lqip >= -524288 && $lqip <= 524287 ) {
			$style .= '--lqip:' . $lqip . ';';
		}
	}

	$color = get_post_meta( $attachment->ID, 'dominant_color', true );
	if ( is_string( $color ) && preg_match( '/^#[0-9a-f]{6}$/', $color ) ) {
		$style .= '--dominant-color:' . $color . ';';
	}

	if ( '' !== $style ) {
		$attr['style'] = $style . ( $attr['style'] ?? '' );
	}

	return $attr;
}

add_filter( 'wp_get_attachment_image_attributes', 'gutenberg_test_upload_operation_lqip_image_attributes', 10, 2 );

/**
 * Adds the stored placeholder values to image tags in content. Block
 * images are rendered through this filter rather than through
 * `wp_get_attachment_image()`, so both paths are needed for the values
 * to reach the front end. As above, stored values are re-validated
 * before being printed into an attribute.
 *
 * @param string $filtered_image The filtered image tag.
 * @param string $context        The context of the image.
 * @param int    $attachment_id  The attachment ID.
 * @return string The image tag with the placeholder style added.
 */
function gutenberg_test_upload_operation_lqip_img_tag( $filtered_image, $context, $attachment_id ) {
	if ( ! is_string( $filtered_image ) || 'the_content' !== $context ) {
		return $filtered_image;
	}

	$processor = new WP_HTML_Tag_Processor( $filtered_image );
	if ( ! $processor->next_tag( array( 'tag_name' => 'IMG' ) ) ) {
		return $filtered_image;
	}

	$style = '';

	$lqip = get_post_meta( $attachment_id, 'lqip', true );
	if ( is_numeric( $lqip ) ) {
		$lqip = (int) $lqip;
		if ( $lqip >= -524288 && $lqip <= 524287 ) {
			$style .= '--lqip:' . $lqip . ';';
		}
	}

	$color = get_post_meta( $attachment_id, 'dominant_color', true );
	if ( is_string( $color ) && preg_match( '/^#[0-9a-f]{6}$/', $color ) ) {
		$style .= '--dominant-color:' . $color . ';';
	}

	if ( '' !== $style ) {
		$existing = $processor->get_attribute( 'style' );
		$processor->set_attribute( 'style', $style . ( is_string( $existing ) ? $existing : '' ) );
	}

	return $processor->get_updated_html();
}

add_filter( 'wp_content_img_tag', 'gutenberg_test_upload_operation_lqip_img_tag', 20, 3 );

/**
 * Enqueues the stylesheet that decodes the placeholder custom properties
 * into a CSS gradient.
 */
function gutenberg_test_upload_operation_lqip_enqueue_styles() {
	wp_enqueue_style(
		'gutenberg-test-upload-operation-lqip',
		plugins_url( 'upload-operation-lqip/assets/lqip.css', __FILE__ ),
		array(),
		filemtime( plugin_dir_path( __FILE__ ) . 'upload-operation-lqip/assets/lqip.css' )
	);
}

add_action( 'wp_enqueue_scripts', 'gutenberg_test_upload_operation_lqip_enqueue_styles' );
