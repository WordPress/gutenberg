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

/**
 * Adds the read-only `status` field to the `wp_block` form, before the sync
 * status, so a pattern that isn't published is visible as such.
 *
 * A merged member is appended to the end of the list, so the `sync-status` and
 * `revisions` members are removed and appended again after `status`, keeping
 * their order.
 *
 * @param Gutenberg_View_Config_Data $data The view configuration container for the entity.
 * @return Gutenberg_View_Config_Data The updated view configuration container.
 */
function _gutenberg_add_status_to_wp_block_view_config( $data ) {
	return $data
		->remove(
			array(
				'form' => array(
					'fields' => array( 'sync-status', 'revisions' ),
				),
			),
			1
		)
		->merge(
			array(
				'form' => array(
					'fields' => array( 'status', 'sync-status', 'revisions' ),
				),
			),
			1
		);
}

/**
 * Registers the entity view configuration filters that layer on top of the base
 * definitions, at a priority between those (5) and third-party callbacks (10).
 *
 * @return void
 */
function gutenberg_register_entity_view_config_filters_7_3() {
	add_filter(
		gutenberg_get_entity_view_config_hook_name( 'postType', 'wp_block' ),
		'_gutenberg_add_status_to_wp_block_view_config',
		6,
		1
	);
}
add_action( 'init', 'gutenberg_register_entity_view_config_filters_7_3' );
