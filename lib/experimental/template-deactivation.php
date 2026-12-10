<?php
/**
 * Deactivating templates.
 *
 * An inactive template is skipped when WordPress resolves the template of a
 * request, so the next template of the hierarchy is used instead. The slugs
 * of the inactive templates are stored per theme, in a theme mod. `index` is
 * always active.
 *
 * Behind the `gutenberg-template-deactivation` experiment.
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
		'gutenberg/v1',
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
 * Registers the read-only Status field of templates. Its value is the
 * `is_active` REST field.
 */
function gutenberg_register_template_is_active_entity_field() {
	wp_register_entity_fields(
		'gutenberg',
		'postType',
		'wp_template',
		array(
			array(
				'id'            => 'is_active',
				'type'          => 'boolean',
				'label'         => __( 'Status', 'gutenberg' ),
				'readOnly'      => true,
				'enableSorting' => false,
				'elements'      => array(
					array(
						'value' => true,
						'label' => __( 'Active', 'gutenberg' ),
					),
					array(
						'value' => false,
						'label' => __( 'Inactive', 'gutenberg' ),
					),
				),
				'filterBy'      => array( 'operators' => array( 'is' ) ),
			),
		)
	);
}
add_action( 'wp_entity_fields_api_init', 'gutenberg_register_template_is_active_entity_field' );

/**
 * Registers the "Deactivate" and "Activate" actions of templates, on block
 * themes. Their JavaScript is in `@wordpress/core-actions/wp_template`.
 */
function gutenberg_register_template_deactivation_entity_actions() {
	if ( ! wp_is_block_theme() || ! current_user_can( 'edit_theme_options' ) ) {
		return;
	}

	wp_register_entity_actions(
		'gutenberg',
		'postType',
		'wp_template',
		array(
			array(
				'id'           => 'deactivate-template',
				'label'        => __( 'Deactivate', 'gutenberg' ),
				'supportsBulk' => true,
			),
			array(
				'id'           => 'activate-template',
				'label'        => __( 'Activate', 'gutenberg' ),
				'supportsBulk' => true,
			),
		),
		'@wordpress/core-actions/wp_template'
	);
}
add_action( 'wp_entity_actions_api_init', 'gutenberg_register_template_deactivation_entity_actions' );
