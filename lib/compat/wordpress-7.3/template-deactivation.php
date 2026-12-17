<?php
/**
 * Deactivating templates.
 *
 * An inactive template is skipped when WordPress resolves the template of a
 * request, so the next template of the hierarchy is used instead. The slugs
 * of the inactive templates are stored per theme, in a theme mod. `index` is
 * always active.
 *
 * The "Deactivate" and "Activate" actions are in packages/core-actions, and
 * the `is_active` field, which shows an "Inactive" badge, in
 * packages/core-fields.
 *
 * @see https://github.com/WordPress/gutenberg/issues/45711
 *
 * @package gutenberg
 */

/**
 * Returns the slugs of the inactive templates of the active theme.
 *
 * @return string[] The slugs.
 */
function gutenberg_get_inactive_templates() {
	$slugs = get_theme_mod( 'inactive_templates', array() );
	return is_array( $slugs ) ? array_values( array_diff( $slugs, array( 'index' ) ) ) : array();
}

/**
 * Removes the inactive templates from the lookups by slug that resolve the
 * template of a request, see resolve_block_template(). Template lists do not
 * look templates up by slug, so they still include the inactive templates.
 *
 * @param WP_Block_Template[] $templates     The templates found.
 * @param array               $query         The query arguments.
 * @param string              $template_type The template type.
 * @return WP_Block_Template[] The templates found, without the inactive ones.
 */
function gutenberg_filter_inactive_templates( $templates, $query, $template_type ) {
	if ( 'wp_template' !== $template_type || empty( $query['slug__in'] ) || isset( $query['wp_id'] ) ) {
		return $templates;
	}

	$inactive = gutenberg_get_inactive_templates();
	return array_values(
		array_filter(
			$templates,
			static function ( $template ) use ( $inactive ) {
				return ! in_array( $template->slug, $inactive, true );
			}
		)
	);
}
add_filter( 'get_block_templates', 'gutenberg_filter_inactive_templates', 10, 3 );

/**
 * Registers the `is_active` field of templates and the route that activates
 * and deactivates them.
 */
function gutenberg_register_template_deactivation_rest_api() {
	register_rest_field(
		'wp_template',
		'is_active',
		array(
			'get_callback' => static function ( $template ) {
				return ! in_array( $template['slug'] ?? '', gutenberg_get_inactive_templates(), true );
			},
			'schema'       => array(
				'description' => __( 'Whether the template is used to render the site.', 'gutenberg' ),
				'type'        => 'boolean',
				'context'     => array( 'view', 'edit', 'embed' ),
				'readonly'    => true,
			),
		)
	);

	register_rest_route(
		'wp/v2',
		'/inactive-templates',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'permission_callback' => static function () {
				return current_user_can( 'edit_theme_options' );
			},
			'args'                => array(
				'slugs'  => array(
					'type'     => 'array',
					'items'    => array( 'type' => 'string' ),
					'required' => true,
				),
				'active' => array(
					'type'     => 'boolean',
					'required' => true,
				),
			),
			'callback'            => static function ( WP_REST_Request $request ) {
				$slugs    = array_map( 'sanitize_title', $request['slugs'] );
				$inactive = gutenberg_get_inactive_templates();
				$inactive = $request['active']
					? array_diff( $inactive, $slugs )
					: array_unique( array_merge( $inactive, $slugs ) );
				$inactive = array_values( array_diff( $inactive, array( 'index' ) ) );
				set_theme_mod( 'inactive_templates', $inactive );
				return rest_ensure_response( $inactive );
			},
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_template_deactivation_rest_api' );

/**
 * Lists the inactive templates in a view of their own, in the sidebar of the
 * templates list, and shows the `is_active` field, an "Inactive" badge, in
 * the default view.
 *
 * @param Gutenberg_View_Config_Data $data The view configuration of templates.
 * @return Gutenberg_View_Config_Data The updated view configuration.
 */
function gutenberg_add_inactive_templates_to_wp_template_view_config( $data ) {
	return $data->merge(
		array(
			'default_view' => array(
				'fields' => array( 'is_active' ),
			),
			'view_list'    => array(
				array(
					'title' => __( 'Inactive templates', 'gutenberg' ),
					'slug'  => 'inactive',
					'view'  => array(
						'filters' => array(
							array(
								'field'    => 'is_active',
								'operator' => 'is',
								'value'    => false,
								'isLocked' => true,
							),
						),
					),
				),
			),
		),
		1
	);
}
add_filter( 'get_entity_view_config_posttype_wp_template', 'gutenberg_add_inactive_templates_to_wp_template_view_config', 7 );
