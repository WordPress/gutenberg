<?php
/**
 * Entity view configuration changes for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Shows the label of the `featured_media` field above it in the post form, so
 * sighted users can tell what the image is for once one is set.
 *
 * The patch merges into the existing `featured_media` member by id, leaving the
 * rest of the form untouched.
 *
 * @param Gutenberg_View_Config_Data $data The view configuration container for the entity.
 * @return Gutenberg_View_Config_Data The updated view configuration container.
 */
function _gutenberg_update_featured_media_layout_in_view_config( $data ) {
	return $data->merge(
		array(
			'form' => array(
				'fields' => array(
					array(
						'id'     => 'featured_media',
						'layout' => array(
							'type'          => 'regular',
							'labelPosition' => 'top',
						),
					),
				),
			),
		),
		1
	);
}

/**
 * Layers the `featured_media` layout on top of the view configuration of every
 * post type that uses the default form, including custom post types registered
 * at any point.
 *
 * A member that is absent would be appended instead of merged, so post types
 * whose base definition provides its own form are skipped.
 *
 * @param string $post_type The post type being registered.
 * @return void
 */
function gutenberg_register_featured_media_layout_7_3( $post_type ) {
	if ( in_array( $post_type, GUTENBERG_VIEW_CONFIG_POST_TYPES_WITH_OWN_FORM, true ) ) {
		return;
	}

	add_filter(
		gutenberg_get_entity_view_config_hook_name( 'postType', $post_type ),
		'_gutenberg_update_featured_media_layout_in_view_config',
		6,
		1
	);
}
add_action( 'registered_post_type', 'gutenberg_register_featured_media_layout_7_3' );
