<?php
/**
 * Extensible Site Editor experiment integration.
 *
 * Only loaded while the `gutenberg-extensible-site-editor` experiment is
 * enabled (see lib/load.php).
 *
 * @package gutenberg
 */

/**
 * Redirect the Appearance > Design menu to the extensible site editor.
 *
 * @global array $submenu WordPress admin submenu array.
 */
function gutenberg_redirect_to_extensible_site_editor() {
	// Update the Design submenu item to point to the extensible site editor.
	global $submenu;
	if ( $submenu && isset( $submenu['themes.php'] ) ) {
		foreach ( $submenu['themes.php'] as $key => $item ) {
			// Find the Design/site-editor menu item and update its URL.
			if ( isset( $item[2] ) && 'site-editor.php' === $item[2] ) {
				$submenu['themes.php'][ $key ][2] = 'admin.php?page=site-editor-v2';
				break;
			}
		}
	}
}
add_action( 'admin_menu', 'gutenberg_redirect_to_extensible_site_editor', 100 );

/**
 * Unregisters the "View revisions" action of every post type, so the lists of
 * the extensible site editor do not show it.
 *
 * The registry is the same for every screen, so the lists of the site editor
 * and of the other screens lose it too while the experiment is enabled.
 *
 * Hooked at the default priority, after the core actions are registered, see
 * register_core_entity_actions().
 */
function gutenberg_unregister_view_post_revisions_entity_action() {
	foreach ( get_post_types( array( 'show_in_rest' => true ) ) as $post_type ) {
		wp_unregister_entity_actions( 'postType', $post_type, array( 'view-post-revisions' ) );
	}
}
add_action( 'wp_entity_actions_api_init', 'gutenberg_unregister_view_post_revisions_entity_action' );

/**
 * Exposes search engine visibility through the settings endpoint, for the
 * site settings in the extensible site editor.
 *
 * The settings endpoint already requires `manage_options` to read or change a
 * setting, as Settings > Reading does. The schema limits the value to 0 or 1:
 * core compares the option with the string '0', so it must never be stored
 * empty.
 */
function gutenberg_extensible_site_editor_register_blog_public_setting() {
	$registered = get_registered_settings();
	if ( ! empty( $registered['blog_public']['show_in_rest'] ) ) {
		return;
	}

	register_setting(
		'reading',
		'blog_public',
		array(
			'show_in_rest' => array(
				'schema' => array(
					'enum' => array( 0, 1 ),
				),
			),
			'type'         => 'integer',
			'label'        => __( 'Search engine visibility', 'gutenberg' ),
			'description'  => __( 'Whether search engines may index the site: 1 to allow it, 0 to discourage it.', 'gutenberg' ),
			'default'      => 1,
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_extensible_site_editor_register_blog_public_setting', 11 );

/**
 * Labels the settings the extensible site editor edits, which core registers
 * without one, so the review of unsaved changes names them. Also limits the
 * site language to the installed languages, and lists them in the settings
 * schema, so the editor can offer them as choices.
 *
 * An empty site language is English (United States), as Settings > General
 * stores it.
 *
 * @param array  $args         The setting's arguments.
 * @param array  $defaults     The default arguments.
 * @param string $option_group The setting's group.
 * @param string $option_name  The setting's option name.
 * @return array The setting's arguments.
 */
function gutenberg_extensible_site_editor_setting_args( $args, $defaults, $option_group, $option_name ) {
	if ( empty( $args['show_in_rest'] ) ) {
		return $args;
	}

	$labels = array(
		'posts_per_page'  => __( 'Posts per page', 'gutenberg' ),
		'WPLANG'          => __( 'Site language', 'gutenberg' ),
		'timezone_string' => __( 'Timezone', 'gutenberg' ),
		'date_format'     => __( 'Date format', 'gutenberg' ),
		'time_format'     => __( 'Time format', 'gutenberg' ),
	);
	if ( isset( $labels[ $option_name ] ) && empty( $args['label'] ) ) {
		$args['label'] = $labels[ $option_name ];
	}

	if ( 'WPLANG' !== $option_name ) {
		return $args;
	}

	$show_in_rest = is_array( $args['show_in_rest'] ) ? $args['show_in_rest'] : array();
	$schema       = isset( $show_in_rest['schema'] ) && is_array( $show_in_rest['schema'] ) ? $show_in_rest['schema'] : array();

	$schema['enum']         = array_values( array_unique( array_merge( array( '', 'en_US' ), get_available_languages() ) ) );
	$show_in_rest['schema'] = $schema;
	$args['show_in_rest']   = $show_in_rest;

	return $args;
}
add_filter( 'register_setting_args', 'gutenberg_extensible_site_editor_setting_args', 10, 4 );
