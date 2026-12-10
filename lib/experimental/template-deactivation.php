<?php
/**
 * Deactivating theme templates.
 *
 * A theme that ships a template, such as `front-page.html`, forces it on the
 * site: a user can edit it, but not stop it from being used. This lets a user
 * deactivate a template of the template hierarchy instead. An inactive
 * template is skipped when WordPress resolves the template of a request, so
 * the next template of the hierarchy renders it, as if the theme did not have
 * the template. Activating it again restores it, with any change the user
 * made to it.
 *
 * The slugs of the inactive templates are stored per theme, in the
 * `inactive_templates` theme mod, so they do not follow the site to another
 * theme. They are exposed to the REST API as the `inactive_templates` site
 * setting, and each template says whether it is active in its `is_active`
 * REST field.
 *
 * Any template can be deactivated but `index`, the one every hierarchy ends
 * with, which is always active. A custom template that is inactive no longer
 * renders the posts assigned to it: the template hierarchy renders them.
 *
 * Behind the `gutenberg-template-deactivation` experiment.
 *
 * @see https://github.com/WordPress/gutenberg/issues/45711
 *
 * @package gutenberg
 */

/**
 * The name of the option the REST API exposes, and of the theme mod storing
 * its value for the active theme.
 */
const GUTENBERG_INACTIVE_TEMPLATES_OPTION = 'inactive_templates';

/**
 * Normalizes a list of template slugs to the slugs that can be inactive: unique
 * non-empty slugs, without `index`.
 *
 * @param mixed $slugs The slugs.
 * @return string[] The slugs that can be inactive, in their original order.
 */
function gutenberg_sanitize_inactive_templates( $slugs ) {
	if ( ! is_array( $slugs ) ) {
		return array();
	}

	$sanitized = array();
	foreach ( $slugs as $slug ) {
		if ( ! is_string( $slug ) ) {
			continue;
		}
		$slug = sanitize_title( $slug );
		if ( '' === $slug || 'index' === $slug || in_array( $slug, $sanitized, true ) ) {
			continue;
		}
		$sanitized[] = $slug;
	}

	return $sanitized;
}

/**
 * Returns the slugs of the templates the user deactivated for the active theme.
 *
 * @return string[] The slugs of the inactive templates.
 */
function gutenberg_get_inactive_templates() {
	return gutenberg_sanitize_inactive_templates( get_theme_mod( GUTENBERG_INACTIVE_TEMPLATES_OPTION, array() ) );
}

/**
 * Returns whether a template is active: whether it renders the requests the
 * template hierarchy matches it to.
 *
 * @param WP_Block_Template $template The template.
 * @return bool Whether the template is active.
 */
function gutenberg_is_template_active( $template ) {
	if ( ! $template instanceof WP_Block_Template || 'wp_template' !== $template->type ) {
		return true;
	}

	return ! in_array( $template->slug, gutenberg_get_inactive_templates(), true );
}

/**
 * Registers the `inactive_templates` setting, whose value is stored in the
 * theme mod of the same name, see gutenberg_get_inactive_templates_option()
 * and gutenberg_update_inactive_templates_option().
 */
function gutenberg_register_inactive_templates_setting() {
	register_setting(
		'gutenberg',
		GUTENBERG_INACTIVE_TEMPLATES_OPTION,
		array(
			'type'              => 'array',
			'description'       => __( 'The slugs of the templates of the active theme that are not used to render the site.', 'gutenberg' ),
			'sanitize_callback' => 'gutenberg_sanitize_inactive_templates',
			'default'           => array(),
			'show_in_rest'      => array(
				'schema' => array(
					'type'  => 'array',
					'items' => array(
						'type' => 'string',
					),
				),
			),
		)
	);
}
add_action( 'init', 'gutenberg_register_inactive_templates_setting' );

/**
 * Reads the `inactive_templates` option from the theme mod of the active
 * theme.
 *
 * @return string[] The slugs of the inactive templates.
 */
function gutenberg_get_inactive_templates_option() {
	return gutenberg_get_inactive_templates();
}
add_filter( 'pre_option_' . GUTENBERG_INACTIVE_TEMPLATES_OPTION, 'gutenberg_get_inactive_templates_option' );

/**
 * Stores the `inactive_templates` option in the theme mod of the active theme
 * rather than in the options table.
 *
 * Returning the old value stops update_option() before it writes the option.
 *
 * @param mixed $value     The new, sanitized, value.
 * @param mixed $old_value The current value.
 * @return mixed The current value.
 */
function gutenberg_update_inactive_templates_option( $value, $old_value ) {
	set_theme_mod( GUTENBERG_INACTIVE_TEMPLATES_OPTION, gutenberg_sanitize_inactive_templates( $value ) );
	return $old_value;
}
add_filter( 'pre_update_option_' . GUTENBERG_INACTIVE_TEMPLATES_OPTION, 'gutenberg_update_inactive_templates_option', 10, 2 );

/**
 * Clears the theme mod of the active theme when the `inactive_templates`
 * setting is set to `null` through the REST API, so every template is active
 * again.
 *
 * The settings route deletes the option for `null`, but delete_option() does
 * nothing for an option that is not in the options table, which this one
 * never is.
 *
 * @param bool   $updated Whether the setting was updated already.
 * @param string $name    The name of the setting.
 * @param mixed  $value   The new value.
 * @return bool Whether the setting was updated.
 */
function gutenberg_reset_inactive_templates_setting( $updated, $name, $value ) {
	if ( $updated || GUTENBERG_INACTIVE_TEMPLATES_OPTION !== $name || null !== $value ) {
		return $updated;
	}
	remove_theme_mod( GUTENBERG_INACTIVE_TEMPLATES_OPTION );
	return true;
}
add_filter( 'rest_pre_update_setting', 'gutenberg_reset_inactive_templates_setting', 10, 3 );

/**
 * Removes the inactive templates from the templates found for a list of slugs.
 *
 * WordPress looks templates up by slug, with the `slug__in` query argument,
 * to resolve the template of a request, see resolve_block_template(): for the
 * front end, for the template the editors show for a post, and for the
 * template lookups of the REST API. Without its inactive templates, the
 * lookup finds the next template of the hierarchy. The lists of templates,
 * such as the one of the site editor, do not query slugs, so they still
 * include the inactive templates, which can be activated from there.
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

	return array_values( array_filter( $templates, 'gutenberg_is_template_active' ) );
}
add_filter( 'get_block_templates', 'gutenberg_filter_inactive_templates', 10, 3 );

/**
 * Adds the `is_active` field to the templates of the REST API.
 */
function gutenberg_register_template_is_active_rest_field() {
	register_rest_field(
		'wp_template',
		'is_active',
		array(
			'get_callback' => static function ( $template ) {
				return ! in_array( $template['slug'] ?? '', gutenberg_get_inactive_templates(), true );
			},
			'schema'       => array(
				'description' => __( 'Whether the template is used to render the site. Inactive templates are skipped by the template hierarchy.', 'gutenberg' ),
				'type'        => 'boolean',
				'context'     => array( 'view', 'edit', 'embed' ),
				'readonly'    => true,
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_template_is_active_rest_field' );

/**
 * Registers the `is_active` field of templates, which shows whether each
 * template is active and filters the inactive ones.
 *
 * Its value is the `is_active` REST field: it has no JavaScript parts.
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
				'filterBy'      => array(
					'operators' => array( 'is' ),
				),
			),
		)
	);
}
add_action( 'wp_entity_fields_api_init', 'gutenberg_register_template_is_active_entity_field' );

/**
 * Registers the "Deactivate" and "Activate" actions of templates, for the
 * users who can change the site settings that store which templates are
 * inactive, when the theme is a block theme. Their JavaScript parts are in
 * the `@wordpress/core-actions/wp_template` script module.
 */
function gutenberg_register_template_deactivation_entity_actions() {
	if ( ! wp_is_block_theme() || ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_theme_options' ) ) {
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

/**
 * Shows the status of templates in the default view of the templates list,
 * and adds an "Inactive templates" view listing the inactive ones.
 *
 * @param Gutenberg_View_Config_Data $data The view configuration of templates.
 * @return Gutenberg_View_Config_Data The updated view configuration.
 */
function gutenberg_add_template_status_to_wp_template_view_config( $data ) {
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
if ( function_exists( 'gutenberg_get_entity_view_config_hook_name' ) ) {
	add_filter(
		gutenberg_get_entity_view_config_hook_name( 'postType', 'wp_template' ),
		'gutenberg_add_template_status_to_wp_template_view_config',
		7,
		1
	);
}
