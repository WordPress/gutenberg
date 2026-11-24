<?php
/**
 * REST API: Gutenberg_REST_View_Config_Controller_7_3 class
 *
 * @package gutenberg
 */

/**
 * Controller which provides a REST endpoint for retrieving the default
 * view configuration for a given entity type.
 *
 * Extends the 7.2 controller to add an item count to each view list entry, to
 * expose the `quick_edit_form` configuration, the form of the quick edit
 * drawer, and to add the `config` property of a form field, which passes
 * settings to the field's control.
 *
 * @since 7.3.0
 *
 * @see Gutenberg_REST_View_Config_Controller_7_2
 */
class Gutenberg_REST_View_Config_Controller_7_3 extends Gutenberg_REST_View_Config_Controller_7_2 {

	/**
	 * Returns the view configuration for the given entity type.
	 *
	 * Adds the `quick_edit_form` configuration, and an item count to each view
	 * list entry, or `null` when the view's total cannot be counted. The counts
	 * are added here, after every `get_entity_view_config_{$kind}_{$name}`
	 * callback has run, so a callback that changes a view can't leave it with a
	 * stale count.
	 *
	 * @since 7.3.0
	 *
	 * @param WP_REST_Request<array<string, mixed>> $request Full details about the request.
	 * @return WP_REST_Response|WP_Error Response object on success, or WP_Error object on failure.
	 */
	public function get_items( $request ) {
		$kind = $request->get_param( 'kind' );
		$name = $request->get_param( 'name' );

		// The route declares both as strings, so the REST API rejects anything else before this runs.
		if ( ! is_string( $kind ) || ! is_string( $name ) ) {
			return new WP_Error(
				'rest_invalid_param',
				__( 'The entity kind and name must be strings.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}

		$config = gutenberg_add_form_fields_to_quick_edit_form( gutenberg_get_entity_view_config( $kind, $name ), $kind, $name );

		$response = array(
			'kind'    => $kind,
			'name'    => $name,
			'version' => Gutenberg_View_Config_Data::LATEST_VERSION,
		);

		foreach ( array( 'default_view', 'default_layouts', 'view_list', 'form', 'quick_edit_form' ) as $property ) {
			$response[ $property ] = gutenberg_prepare_json_value_for_client(
				$config[ $property ] ?? array(),
				$this->get_property_schema( $property )
			);
		}

		$response = rest_ensure_response( $response );

		// Skip the counting when the request leaves out the view list, such as
		// the editor's request for the form alone.
		if ( ! rest_is_field_included( 'view_list', $this->get_fields_for_response( $request ) ) ) {
			return $response;
		}

		$data = $response->get_data();
		if ( is_array( $data ) && isset( $data['view_list'] ) && is_array( $data['view_list'] ) ) {
			$post_type         = 'postType' === $kind ? $name : '';
			$data['view_list'] = $this->add_counts_to_view_list(
				$post_type,
				$data['view_list'],
				$data['default_view'] ?? array(),
				$data['default_layouts'] ?? array()
			);
			$response->set_data( $data );
		}

		return $response;
	}

	/**
	 * Checks whether the views of a post type can be counted.
	 *
	 * A post type served by `WP_REST_Posts_Controller` lists only the posts
	 * stored in the database, which `wp_count_posts()` counts. Post types with
	 * their own controller, such as patterns and templates, can also list items
	 * that themes and plugins register, which no post count holds.
	 *
	 * @since 7.3.0
	 *
	 * @param string $post_type The post type name.
	 * @return bool Whether the post type's views can be counted.
	 */
	protected function is_countable_post_type( $post_type ) {
		$post_type_object = get_post_type_object( $post_type );
		$controller       = $post_type_object ? $post_type_object->get_rest_controller() : null;

		// Not `instanceof`: a subclass can list items that the post counts don't hold.
		return $controller && WP_REST_Posts_Controller::class === get_class( $controller );
	}

	/**
	 * Returns the schema of a top-level property of the item schema.
	 *
	 * @since 7.3.0
	 *
	 * @param string $property The property name.
	 * @return array<string, mixed> The property schema, or an empty array if the item schema has no such property.
	 */
	private function get_property_schema( $property ) {
		$schema     = $this->get_item_schema();
		$properties = $schema['properties'] ?? null;

		if ( ! is_array( $properties ) || ! isset( $properties[ $property ] ) || ! is_array( $properties[ $property ] ) ) {
			return array();
		}

		return self::with_string_keys( $properties[ $property ] );
	}

	/**
	 * Returns the entries of an array whose keys are strings, as schema objects have.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed> $value The array.
	 * @return array<string, mixed> The entries with string keys.
	 */
	private static function with_string_keys( array $value ) {
		$result = array();
		foreach ( $value as $key => $entry ) {
			if ( is_string( $key ) ) {
				$result[ $key ] = $entry;
			}
		}
		return $result;
	}

	/**
	 * Retrieves the view configuration schema, conforming to JSON Schema.
	 *
	 * Adds the `count` of each entry in the view list, which get_items()
	 * provides, and the `quick_edit_form` property.
	 *
	 * @since 7.3.0
	 *
	 * @return array<string, mixed> Item schema data.
	 */
	public function get_item_schema() {
		if ( ! $this->schema ) {
			$schema     = array_replace_recursive(
				parent::get_item_schema(),
				array(
					'properties' => array(
						'view_list' => array(
							'items' => array(
								'properties' => array(
									'count' => array(
										'description' => __( 'Number of items the view holds, or null when it cannot be counted.', 'gutenberg' ),
										'type'        => array( 'integer', 'null' ),
										'readonly'    => true,
									),
								),
							),
						),
					),
				)
			);
			$properties = isset( $schema['properties'] ) && is_array( $schema['properties'] ) ? $schema['properties'] : array();

			$properties['quick_edit_form'] = array(
				'description' => __( 'Form configuration of the quick edit drawer. Empty when the entity has none, in which case the drawer uses the default form configuration.', 'gutenberg' ),
				'type'        => 'object',
				'readonly'    => true,
				'properties'  => $this->get_form_schema(),
			);

			$schema['properties'] = $properties;
			$this->schema         = $schema;
		}

		$schema = $this->add_additional_fields_schema( $this->schema );

		return is_array( $schema ) ? self::with_string_keys( $schema ) : array();
	}

	/**
	 * Returns the schema for a form field item (string or object).
	 *
	 * @since 7.3.0 Added the `config` property.
	 *
	 * @return array<mixed> Schema for a form field.
	 */
	protected function get_form_field_schema() {
		$schema = parent::get_form_field_schema();

		if ( ! isset( $schema['oneOf'] ) || ! is_array( $schema['oneOf'] ) ) {
			return $schema;
		}

		$one_of = $schema['oneOf'];
		foreach ( $one_of as $index => $field ) {
			if ( ! is_array( $field ) || 'object' !== ( $field['type'] ?? null ) ) {
				continue;
			}

			$field_properties = isset( $field['properties'] ) && is_array( $field['properties'] ) ? $field['properties'] : array();

			$field_properties['config'] = array(
				'description' => __( 'Settings passed to the field control.', 'gutenberg' ),
				'type'        => 'object',
			);

			$field['properties'] = $field_properties;
			$one_of[ $index ]    = $field;
		}
		$schema['oneOf'] = $one_of;

		return $schema;
	}

	/**
	 * Adds the item count of each view to a view list.
	 *
	 * Runs on the view list as the client receives it, after every view config
	 * filter, so a count always describes the view it sits on. Every entry gets a
	 * `count`, so that the field is present whatever the entity. It is `null`
	 * unless a status count answers the view's total: the post type must be
	 * countable (see is_countable_post_type()), and the view must have no
	 * filters, which lists every status but trash, or a single filter on the
	 * status. A view narrowed by anything else, such as a date filter a plugin
	 * added, gets `null` rather than a total it does not hold. That includes
	 * filters a view inherits from the default view or from the defaults of any
	 * layout it can be shown in.
	 *
	 * `wp_count_posts()` answers every view from one cached query, and its
	 * `readable` permission argument keeps private posts the current user cannot
	 * read out of the totals.
	 *
	 * @since 7.3.0
	 *
	 * @param string       $post_type       The post type the view list belongs to,
	 *                                      or an empty string for another entity.
	 * @param array<mixed> $view_list       The view list.
	 * @param mixed        $default_view    The default view the views inherit from.
	 * @param mixed        $default_layouts The default view properties of each layout.
	 * @return array<mixed> The view list, with a count, or `null`, on each entry.
	 */
	protected function add_counts_to_view_list( $post_type, $view_list, $default_view = array(), $default_layouts = array() ) {
		$counts = $this->is_countable_post_type( $post_type ) ? (array) wp_count_posts( $post_type, 'readable' ) : null;

		foreach ( $view_list as $index => $entry ) {
			if ( ! is_array( $entry ) ) {
				continue;
			}

			$statuses = null === $counts ? null : $this->get_view_list_entry_statuses( $entry, $default_view, $default_layouts );
			$count    = null;
			if ( null !== $statuses ) {
				$count = 0;
				foreach ( $statuses as $status ) {
					// wp_count_posts() can give numeric strings, and its filter anything.
					if ( isset( $counts[ $status ] ) && is_numeric( $counts[ $status ] ) ) {
						$count += (int) $counts[ $status ];
					}
				}
			}
			$entry['count']      = $count;
			$view_list[ $index ] = $entry;
		}

		return $view_list;
	}

	/**
	 * Returns the statuses a view list entry lists, when the status is all it
	 * filters by in every layout it can be shown in.
	 *
	 * The user can switch a view to any layout on offer, and each layout's defaults
	 * can bring filters of their own. The server cannot see which layout the user
	 * picked, so a count has to hold in all of them: when the layouts disagree, the
	 * entry has no count.
	 *
	 * The entry and defaults come from view config filters, so their shape is not
	 * trusted.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed> $entry           A view list entry.
	 * @param mixed        $default_view    The default view the entry inherits from.
	 * @param mixed        $default_layouts The default view properties of each layout.
	 * @return string[]|null The statuses, or null when the view filters by anything
	 *                       else in some layout or its shape is not recognized.
	 */
	protected function get_view_list_entry_statuses( $entry, $default_view = array(), $default_layouts = array() ) {
		$view            = isset( $entry['view'] ) ? (array) $entry['view'] : array();
		$default_view    = (array) $default_view;
		$default_layouts = (array) $default_layouts;

		// Without layouts on offer, no layout defaults apply.
		$layouts = empty( $default_layouts ) ? array( array() ) : $default_layouts;

		$statuses = null;
		foreach ( $layouts as $layout_defaults ) {
			$layout_statuses = $this->get_layered_view_statuses(
				array( $default_view, (array) $layout_defaults, $view )
			);
			if ( null === $layout_statuses || ( null !== $statuses && $layout_statuses !== $statuses ) ) {
				return null;
			}
			$statuses = $layout_statuses;
		}

		return $statuses;
	}

	/**
	 * Returns the statuses a view lists, when the status is all it filters by.
	 *
	 * Resolves the view's filters out of its layers as the client does: a later
	 * layer that sets them replaces them outright rather than adding to them. A
	 * `search` in a layer is ignored, as the client drops it from the config and
	 * takes the search from the URL instead.
	 *
	 * @since 7.3.0
	 *
	 * @param array<mixed>[] $layers The view's layers, lowest first.
	 * @return string[]|null The statuses, or null when the view filters by anything
	 *                       else or its shape is not recognized.
	 */
	protected function get_layered_view_statuses( $layers ) {
		$filters = array();
		foreach ( $layers as $layer ) {
			if ( array_key_exists( 'filters', $layer ) ) {
				$filters = $layer['filters'];
			}
		}

		if ( ! is_array( $filters ) ) {
			return null;
		}
		if ( empty( $filters ) ) {
			// Every status but trash, matching what a view without filters queries.
			return array( 'publish', 'future', 'draft', 'pending', 'private' );
		}
		if ( 1 !== count( $filters ) ) {
			return null;
		}

		$filter = (array) reset( $filters );
		if (
			! isset( $filter['field'], $filter['operator'], $filter['value'] ) ||
			'status' !== $filter['field'] ||
			! in_array( $filter['operator'], array( 'is', 'isAny' ), true )
		) {
			return null;
		}

		$values   = is_array( $filter['value'] ) ? $filter['value'] : array( $filter['value'] );
		$statuses = array();
		foreach ( $values as $value ) {
			if ( ! is_string( $value ) ) {
				return null;
			}

			// The REST API also accepts several statuses in one value, separated by
			// commas or spaces, and parses them the same way.
			foreach ( wp_parse_slug_list( $value ) as $status ) {
				if ( 'any' === $status ) {
					// As in WP_Query, `any` is every status not excluded from search.
					$statuses = array_merge( $statuses, array_values( get_post_stati( array( 'exclude_from_search' => false ) ) ) );
				} else {
					$statuses[] = $status;
				}
			}
		}

		// A status listed twice is still queried once.
		return array_values( array_unique( $statuses ) );
	}
}
