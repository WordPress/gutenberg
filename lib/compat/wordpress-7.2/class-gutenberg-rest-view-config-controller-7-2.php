<?php
/**
 * REST API: Gutenberg_REST_View_Config_Controller_7_2 class
 *
 * @package gutenberg
 */

/**
 * Controller which provides a REST endpoint for retrieving the default
 * view configuration for a given entity type.
 *
 * Extends the core controller to describe the table column styles in the
 * item schema and to add the `showPlaceholderIfEmpty` option of the panel
 * form layout.
 *
 * @since 7.2.0
 *
 * @see WP_REST_View_Config_Controller
 */
class Gutenberg_REST_View_Config_Controller_7_2 extends WP_REST_View_Config_Controller {

	/**
	 * Registers the routes for the controller, overriding the route registered
	 * by core.
	 */
	public function register_routes() {
		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base,
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_items' ),
					'permission_callback' => array( $this, 'get_items_permissions_check' ),
					'args'                => array(
						'kind' => array(
							'description' => __( 'Entity kind.', 'gutenberg' ),
							'type'        => 'string',
							'required'    => true,
						),
						'name' => array(
							'description' => __( 'Entity name.', 'gutenberg' ),
							'type'        => 'string',
							'required'    => true,
						),
					),
				),
				'schema' => array( $this, 'get_public_item_schema' ),
			),
			true // override existing route defined by core, if it exists
		);
	}

	/**
	 * Returns the schema for the ColumnStyle type.
	 *
	 * @since 7.2.0 Added descriptions to the column style properties.
	 *
	 * @return array Schema for a column style object.
	 */
	protected function get_column_style_schema() {
		$schema = parent::get_column_style_schema();

		$schema['properties']['width']['description']    = __( 'The width of the column.', 'gutenberg' );
		$schema['properties']['maxWidth']['description'] = __( 'The maximum width of the column.', 'gutenberg' );
		$schema['properties']['minWidth']['description'] = __( 'The minimum width of the column.', 'gutenberg' );
		$schema['properties']['align']['description']    = __( 'The horizontal alignment of the column content.', 'gutenberg' );

		return $schema;
	}

	/**
	 * Returns the layout schema for table-type views (ViewTable, ViewPickerTable).
	 *
	 * @since 7.2.0 Added a description to the `styles` property.
	 *
	 * @return array Schema for a table layout object.
	 */
	protected function get_table_layout_schema() {
		$schema = parent::get_table_layout_schema();

		$schema['properties']['styles']['description'] = __( 'Column styles keyed by field id, for the columns listed in the view fields. The primary column (title, media, and description fields) ignores these styles; in the table layout it takes the width left over by the other columns, or the last column does when there is no primary column.', 'gutenberg' );

		return $schema;
	}

	/**
	 * Returns the schema for a form layout object.
	 *
	 * @since 7.2.0 Added the `showPlaceholderIfEmpty` property to the panel layout.
	 *
	 * @return array Schema for a form layout object.
	 */
	protected function get_form_layout_schema() {
		$schema = parent::get_form_layout_schema();

		foreach ( $schema['oneOf'] as $index => $layout ) {
			if ( array( 'panel' ) === $layout['properties']['type']['enum'] ) {
				$schema['oneOf'][ $index ]['properties']['showPlaceholderIfEmpty'] = array(
					'type' => 'boolean',
				);
			}
		}

		return $schema;
	}
}
