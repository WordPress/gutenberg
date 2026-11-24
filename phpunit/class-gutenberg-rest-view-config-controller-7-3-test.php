<?php
/**
 * Unit tests covering Gutenberg_REST_View_Config_Controller_7_3 functionality.
 *
 * @package gutenberg
 *
 * @coversDefaultClass Gutenberg_REST_View_Config_Controller_7_3
 */
class Tests_REST_View_Config_Controller_7_3 extends WP_Test_REST_TestCase {

	/**
	 * The REST route the controller registers.
	 */
	const ROUTE = '/wp/v2/view-config';

	/**
	 * Editor user id (has `edit_posts`).
	 *
	 * @var int
	 */
	protected static $editor_id;

	/**
	 * Administrator user id (has `edit_theme_options`, which templates need).
	 *
	 * @var int
	 */
	protected static $admin_id;

	/**
	 * Creates the shared users and the pages the view counts are made of.
	 *
	 * @param WP_UnitTest_Factory $factory Factory instance.
	 */
	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$editor_id = $factory->user->create( array( 'role' => 'editor' ) );
		self::$admin_id  = $factory->user->create( array( 'role' => 'administrator' ) );

		$factory->post->create_many(
			2,
			array(
				'post_type'   => 'page',
				'post_status' => 'draft',
			)
		);
		$factory->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
			)
		);
		$factory->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'pending',
			)
		);
		$factory->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'private',
			)
		);
		$factory->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'trash',
			)
		);
		// A post, so that a count on the `post` view list would not be zero.
		$factory->post->create(
			array(
				'post_type'   => 'post',
				'post_status' => 'publish',
			)
		);
	}

	/**
	 * Deletes the shared user.
	 */
	public static function wpTearDownAfterClass() {
		self::delete_user( self::$editor_id );
		self::delete_user( self::$admin_id );
	}

	/**
	 * Returns a post type's view list from the view-config route, keyed by slug.
	 *
	 * @param string   $post_type The post type whose view list to return.
	 * @param int|null $user_id   The user to request as. Defaults to the editor.
	 * @return array The view list entries, keyed by slug.
	 */
	private function get_view_list( $post_type = 'page', $user_id = null ) {
		wp_set_current_user( $user_id ?? self::$editor_id );

		$request = new WP_REST_Request( 'GET', self::ROUTE );
		$request->set_param( 'kind', 'postType' );
		$request->set_param( 'name', $post_type );
		$response = rest_get_server()->dispatch( $request );
		$this->assertSame( 200, $response->get_status() );

		$data = json_decode( wp_json_encode( $response->get_data() ), true );
		return array_column( $data['view_list'], null, 'slug' );
	}

	/**
	 * Requests the view configuration of an entity as an administrator.
	 *
	 * @param string $kind The entity kind.
	 * @param string $name The entity name.
	 * @return array The response data, decoded as JSON.
	 */
	private function get_view_config( $kind, $name ) {
		wp_set_current_user( self::$admin_id );

		$request = new WP_REST_Request( 'GET', self::ROUTE );
		$request->set_param( 'kind', $kind );
		$request->set_param( 'name', $name );

		return json_decode( wp_json_encode( rest_get_server()->dispatch( $request )->get_data() ), true );
	}

	/**
	 * Returns the ids of the top-level fields of a form.
	 *
	 * @param array $form The form configuration.
	 * @return string[] The field ids.
	 */
	private function get_field_ids( $form ) {
		return array_map(
			static function ( $field ) {
				return is_string( $field ) ? $field : $field['id'];
			},
			$form['fields']
		);
	}

	/**
	 * The route is served by the 7.3 controller, not the 7.2 one.
	 */
	public function test_route_is_served_by_the_7_3_controller() {
		$routes = rest_get_server()->get_routes();

		$this->assertArrayHasKey( self::ROUTE, $routes );
		$this->assertCount( 1, $routes[ self::ROUTE ], 'The route should be registered once.' );
		$this->assertInstanceOf( 'Gutenberg_REST_View_Config_Controller_7_3', $routes[ self::ROUTE ][0]['callback'][0] );
	}

	/**
	 * The item schema describes the count of each view list entry.
	 *
	 * @covers ::get_item_schema
	 */
	public function test_item_schema_describes_view_list_count() {
		$controller = new Gutenberg_REST_View_Config_Controller_7_3();
		$schema     = $controller->get_item_schema();

		$count = $schema['properties']['view_list']['items']['properties']['count'];

		$this->assertSame( array( 'integer', 'null' ), $count['type'] );
		$this->assertTrue( $count['readonly'] );
	}

	/**
	 * Each status view of the `page` view list counts the pages in its status,
	 * and the "All" view counts every status but trash, private included.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_page_status_views() {
		$view_list = $this->get_view_list();

		$this->assertSame( 5, $view_list['all']['count'] );
		$this->assertSame( 1, $view_list['published']['count'] );
		$this->assertSame( 0, $view_list['future']['count'] );
		$this->assertSame( 2, $view_list['drafts']['count'] );
		$this->assertSame( 1, $view_list['pending']['count'] );
		$this->assertSame( 1, $view_list['private']['count'] );
		$this->assertSame( 1, $view_list['trash']['count'] );
	}

	/**
	 * A view narrowed by more than its status gets a `null` count, since a
	 * status total would not describe it.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_omits_count_of_view_narrowed_by_other_filters() {
		$narrow_drafts = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug' => 'drafts',
							'view' => array(
								'filters' => array(
									array(
										'field'    => 'date',
										'operator' => 'after',
										'value'    => '2018-01-01T00:00:00',
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $narrow_drafts );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $narrow_drafts );

		$this->assertNull( $view_list['drafts']['count'] );
		$this->assertSame( 1, $view_list['published']['count'], 'Views the filter leaves alone keep their count.' );
	}

	/**
	 * A view a plugin adds gets a count when the status is all it filters by.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_added_status_only_view() {
		$add_unpublished = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug'  => 'unpublished',
							'title' => 'Unpublished',
							'view'  => array(
								'filters' => array(
									array(
										'field'    => 'status',
										'operator' => 'isAny',
										'value'    => array( 'draft', 'pending' ),
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_unpublished );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $add_unpublished );

		$this->assertSame( 3, $view_list['unpublished']['count'] );
	}

	/**
	 * A view without filters of its own inherits those of the default view, so
	 * a filter there leaves the "All" view without a count. The status views
	 * set their own filters, which replace the inherited ones, so they keep
	 * theirs.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_omits_count_of_view_inheriting_default_view_filters() {
		$filter_default_view = static function ( $data ) {
			return $data->merge(
				array(
					'default_view' => array(
						'filters' => array(
							array(
								'field'    => 'author',
								'operator' => 'isAny',
								'value'    => array( 1 ),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $filter_default_view );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $filter_default_view );

		$this->assertNull( $view_list['all']['count'] );
		$this->assertSame( 2, $view_list['drafts']['count'] );
	}

	/**
	 * A view without filters of its own also inherits those of its layout's
	 * defaults, which take precedence over the default view's.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_omits_count_of_view_inheriting_layout_filters() {
		$filter_table_layout = static function ( $data ) {
			return $data->merge(
				array(
					'default_view'    => array( 'type' => 'table' ),
					'default_layouts' => array(
						'table' => array(
							'filters' => array(
								array(
									'field'    => 'author',
									'operator' => 'isAny',
									'value'    => array( 1 ),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $filter_table_layout );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $filter_table_layout );

		$this->assertNull( $view_list['all']['count'] );
		$this->assertSame( 2, $view_list['drafts']['count'] );
	}

	/**
	 * The user can switch a view to any layout on offer, which the server cannot
	 * see, so a filter in the defaults of a layout other than the default one
	 * also leaves the "All" view without a count.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_omits_count_when_another_layout_has_filters() {
		$filter_table_layout = static function ( $data ) {
			return $data->merge(
				array(
					'default_layouts' => array(
						'table' => array(
							'filters' => array(
								array(
									'field'    => 'author',
									'operator' => 'isAny',
									'value'    => array( 1 ),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $filter_table_layout );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $filter_table_layout );

		$this->assertNull( $view_list['all']['count'] );
		$this->assertSame( 2, $view_list['drafts']['count'], 'Views with filters of their own keep their count in every layout.' );
	}

	/**
	 * A search in the config does not narrow the views: the client drops it and
	 * takes the search from the URL instead.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_views_despite_a_search_in_the_config() {
		$search_default_view = static function ( $data ) {
			return $data->merge(
				array(
					'default_view' => array( 'search' => 'hello' ),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $search_default_view );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $search_default_view );

		$this->assertSame( 5, $view_list['all']['count'] );
		$this->assertSame( 2, $view_list['drafts']['count'] );
	}

	/**
	 * A status listed twice in a view's filter is counted once, as the query
	 * lists it once.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_a_repeated_status_once() {
		$add_repeated = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug'  => 'repeated',
							'title' => 'Repeated',
							'view'  => array(
								'filters' => array(
									array(
										'field'    => 'status',
										'operator' => 'isAny',
										'value'    => array( 'draft', 'draft', 'pending' ),
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_repeated );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $add_repeated );

		$this->assertSame( 3, $view_list['repeated']['count'] );
	}

	/**
	 * A view whose status filter lists several statuses in one comma-separated
	 * value, as the REST API accepts, counts each of them.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_comma_separated_statuses() {
		$add_comma_separated = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug'  => 'comma-separated',
							'title' => 'Comma-separated',
							'view'  => array(
								'filters' => array(
									array(
										'field'    => 'status',
										'operator' => 'is',
										'value'    => 'draft, pending',
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_comma_separated );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $add_comma_separated );

		$this->assertSame( 3, $view_list['comma-separated']['count'] );
	}

	/**
	 * A view whose status filter lists several statuses in one space-separated
	 * value, as the REST API also accepts, counts each of them.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_space_separated_statuses() {
		$add_space_separated = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug'  => 'space-separated',
							'title' => 'Space-separated',
							'view'  => array(
								'filters' => array(
									array(
										'field'    => 'status',
										'operator' => 'is',
										'value'    => 'draft pending',
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_space_separated );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $add_space_separated );

		$this->assertSame( 3, $view_list['space-separated']['count'] );
	}

	/**
	 * A view filtered on the `any` status counts every status the REST API
	 * queries for it, which includes private and leaves out trash.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_counts_any_status() {
		$add_any = static function ( $data ) {
			return $data->merge(
				array(
					'view_list' => array(
						array(
							'slug'  => 'any',
							'title' => 'Any',
							'view'  => array(
								'filters' => array(
									array(
										'field'    => 'status',
										'operator' => 'is',
										'value'    => 'any',
									),
								),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_any );
		$view_list = $this->get_view_list();
		remove_filter( 'get_entity_view_config_posttype_page', $add_any );

		$this->assertSame( 5, $view_list['any']['count'] );
	}

	/**
	 * The view list of another post type served by `WP_REST_Posts_Controller`,
	 * such as `post`, is counted the same way.
	 *
	 * @covers ::get_items
	 * @covers ::is_countable_post_type
	 */
	public function test_get_items_counts_views_of_other_post_types() {
		$view_list = $this->get_view_list( 'post' );

		$this->assertSame( 1, $view_list['all']['count'] );
	}

	/**
	 * A custom post type that keeps the default REST controller is counted.
	 *
	 * @covers ::get_items
	 * @covers ::is_countable_post_type
	 */
	public function test_get_items_counts_views_of_custom_post_type() {
		register_post_type(
			'gb_view_count_cpt',
			array(
				'public'       => true,
				'show_in_rest' => true,
			)
		);
		self::factory()->post->create_many(
			3,
			array(
				'post_type'   => 'gb_view_count_cpt',
				'post_status' => 'publish',
			)
		);

		$view_list = $this->get_view_list( 'gb_view_count_cpt' );
		unregister_post_type( 'gb_view_count_cpt' );

		$this->assertSame( 3, $view_list['all']['count'] );
	}

	/**
	 * A post type with a REST controller of its own can list items that no
	 * post count holds, so each of its views gets a `null` count.
	 *
	 * @dataProvider data_post_types_with_their_own_controller
	 *
	 * @covers ::get_items
	 * @covers ::is_countable_post_type
	 *
	 * @param string $post_type The post type name.
	 */
	public function test_get_items_sets_null_counts_for_post_types_with_their_own_controller( $post_type ) {
		$view_list = $this->get_view_list( $post_type, self::$admin_id );

		$this->assertNotEmpty( $view_list );
		foreach ( $view_list as $slug => $entry ) {
			$this->assertArrayHasKey( 'count', $entry, "The `$slug` view should have a count." );
			$this->assertNull( $entry['count'], "The `$slug` view should have a null count." );
		}
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{string}>
	 */
	public static function data_post_types_with_their_own_controller() {
		return array(
			'patterns'       => array( 'wp_block' ),
			'templates'      => array( 'wp_template' ),
			'template parts' => array( 'wp_template_part' ),
		);
	}

	/**
	 * A custom post type whose REST controller was replaced gets `null` counts,
	 * since the replacement may list other items than the stored posts.
	 *
	 * @covers ::get_items
	 * @covers ::is_countable_post_type
	 */
	public function test_get_items_sets_null_counts_for_replaced_controller() {
		register_post_type(
			'gb_view_count_cpt',
			array(
				'public'                => true,
				'show_in_rest'          => true,
				'rest_controller_class' => 'WP_REST_Blocks_Controller',
			)
		);
		self::factory()->post->create(
			array(
				'post_type'   => 'gb_view_count_cpt',
				'post_status' => 'publish',
			)
		);

		$view_list = $this->get_view_list( 'gb_view_count_cpt' );
		unregister_post_type( 'gb_view_count_cpt' );

		$this->assertArrayHasKey( 'count', $view_list['all'] );
		$this->assertNull( $view_list['all']['count'] );
	}

	/**
	 * The counts are not computed when the request leaves out the view list.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_skips_counts_when_view_list_is_not_requested() {
		wp_set_current_user( self::$editor_id );

		$count_calls = 0;
		$count_posts = static function ( $counts ) use ( &$count_calls ) {
			++$count_calls;
			return $counts;
		};
		add_filter( 'wp_count_posts', $count_posts );

		$request = new WP_REST_Request( 'GET', self::ROUTE );
		$request->set_param( 'kind', 'postType' );
		$request->set_param( 'name', 'page' );
		$request->set_param( '_fields', 'form' );
		$response = rest_get_server()->dispatch( $request );

		remove_filter( 'wp_count_posts', $count_posts );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 0, $count_calls );
	}

	/**
	 * The item schema describes the quick edit form and the `config` of a
	 * form field.
	 *
	 * @covers ::get_item_schema
	 * @covers ::get_form_field_schema
	 */
	public function test_item_schema_describes_the_quick_edit_form() {
		$controller = new Gutenberg_REST_View_Config_Controller_7_3();
		$schema     = $controller->get_item_schema();

		$this->assertArrayHasKey( 'quick_edit_form', $schema['properties'] );

		$field_schema = $schema['properties']['quick_edit_form']['properties']['fields']['items']['oneOf'][1];
		$this->assertSame( 'object', $field_schema['properties']['config']['type'] );
	}

	/**
	 * A post type using the default form gets the default quick edit form,
	 * with the status as a compact control and no scheduled date.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_returns_the_default_quick_edit_form_for_pages() {
		$data = $this->get_view_config( 'postType', 'page' );

		$ids = $this->get_field_ids( $data['quick_edit_form'] );
		$this->assertContains( 'status', $ids );
		$this->assertNotContains( 'scheduled_date', $ids );
		$this->assertSame( 'password', $ids[ array_search( 'discussion', $ids, true ) + 1 ], 'The password should follow the discussion.' );

		$status = $data['quick_edit_form']['fields'][ array_search( 'status', $ids, true ) ];
		$this->assertSame( array( 'compact' => true ), $status['config'] );
		$this->assertSame( 'regular', $status['layout']['type'] );
	}

	/**
	 * A post type providing its own form has no quick edit form, so the
	 * drawer uses its form.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_returns_an_empty_quick_edit_form_for_post_types_with_their_own_form() {
		$data = $this->get_view_config( 'postType', 'wp_template' );

		$this->assertEmpty( $data['quick_edit_form'] );
	}

	/**
	 * A field a plugin adds to the form of a post type is added to the end of
	 * its quick edit form, keeping its layout, as the drawer used the form
	 * before it had its own.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_adds_the_fields_plugins_add_to_the_form_to_the_quick_edit_form() {
		$add_fields = static function ( $data ) {
			return $data->merge(
				array(
					'form' => array(
						'fields' => array(
							'subtitle',
							array(
								'id'     => 'rating',
								'layout' => array( 'type' => 'regular' ),
							),
						),
					),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_fields );

		$data = $this->get_view_config( 'postType', 'page' );

		remove_filter( 'get_entity_view_config_posttype_page', $add_fields );

		$fields = $data['quick_edit_form']['fields'];
		$this->assertSame( array( 'subtitle', 'rating' ), array_slice( $this->get_field_ids( $data['quick_edit_form'] ), -2 ) );
		$this->assertSame( array( 'type' => 'regular' ), end( $fields )['layout'], 'The field should keep its layout.' );
		$this->assertNotContains( 'scheduled_date', $this->get_field_ids( $data['quick_edit_form'] ), 'The fields of the default form should not be added.' );
	}

	/**
	 * A field a plugin adds to both forms keeps the place the quick edit form
	 * gives it, and is not added twice.
	 *
	 * @covers ::get_items
	 */
	public function test_get_items_does_not_add_a_field_the_quick_edit_form_lists() {
		$add_fields = static function ( $data ) {
			return $data->merge(
				array(
					'form'            => array( 'fields' => array( 'subtitle' ) ),
					'quick_edit_form' => array( 'fields' => array( 'subtitle', 'date' ) ),
				),
				1
			);
		};
		add_filter( 'get_entity_view_config_posttype_page', $add_fields );

		$data = $this->get_view_config( 'postType', 'page' );

		remove_filter( 'get_entity_view_config_posttype_page', $add_fields );

		$ids = $this->get_field_ids( $data['quick_edit_form'] );
		$this->assertCount( 1, array_keys( $ids, 'subtitle', true ) );
		$this->assertSame( 'subtitle', end( $ids ) );
	}
}
