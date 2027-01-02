<?php

/**
 * Test WP_Theme_JSON_Sanitizer_Gutenberg class.
 *
 * @package gutenberg
 *
 * @since 7.3.0
 */
class WP_Theme_JSON_Sanitizer_Gutenberg_Test extends WP_UnitTestCase {

	/**
	 * Structures with exactly one invalid value, each paired with the diagnostic that value produces.
	 *
	 * @return array[]
	 */
	public function data_dropped_values_are_reported() {
		return array(
			'unknown top-level key'                      => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'stylez'  => array(),
				),
				array( 'theme_json_unknown_key', array( 'stylez' ) ),
			),
			'unknown setting key'                        => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'color' => array(
							'palette'   => array(),
							'invention' => true,
						),
					),
				),
				array( 'theme_json_unknown_key', array( 'settings', 'color', 'invention' ) ),
			),
			'unknown style key'                          => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'typography' => array(
							'fontSize'  => '1rem',
							'fontSizes' => array(),
						),
					),
				),
				array( 'theme_json_unknown_key', array( 'styles', 'typography', 'fontSizes' ) ),
			),
			'unregistered block in settings'             => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'blocks' => array(
							'core/not-a-block' => array( 'color' => array( 'text' => false ) ),
						),
					),
				),
				array( 'theme_json_unregistered_block', array( 'settings', 'blocks', 'core/not-a-block' ) ),
			),
			'unregistered block in styles'               => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/not-a-block' => array( 'color' => array( 'text' => 'red' ) ),
						),
					),
				),
				array( 'theme_json_unregistered_block', array( 'styles', 'blocks', 'core/not-a-block' ) ),
			),
			'unregistered block style variation'         => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/button' => array(
								'variations' => array(
									'not-a-variation' => array( 'color' => array( 'text' => 'red' ) ),
								),
							),
						),
					),
				),
				array( 'theme_json_unregistered_variation', array( 'styles', 'blocks', 'core/button', 'variations', 'not-a-variation' ) ),
			),
			'unregistered shared style variation'        => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array(
							'not-a-variation' => array( 'color' => array( 'text' => 'red' ) ),
						),
					),
				),
				array( 'theme_json_unregistered_variation', array( 'styles', 'variations', 'not-a-variation' ) ),
			),
			'shared style variations that are not an object' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array( 'variations' => 'bad' ),
				),
				array( 'theme_json_expected_object', array( 'styles', 'variations' ) ),
			),
			'registered shared style variation that is not an object' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array( 'variations' => array( 'outline' => 'bad' ) ),
				),
				array( 'theme_json_expected_object', array( 'styles', 'variations', 'outline' ) ),
			),
			'shared style variation value, copied to every block that registers outline' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array( 'variations' => array( 'outline' => array( 'color' => 'red' ) ) ),
				),
				array( 'theme_json_expected_object', array( 'styles', 'variations', 'outline', 'color' ) ),
			),
			'block style variation value that overrides a shared one' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => array(
							'core/button' => array( 'variations' => array( 'outline' => array( 'color' => 'red' ) ) ),
						),
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks', 'core/button', 'variations', 'outline', 'color' ) ),
			),
			'blocks that are not an object, beside a shared style variation' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => 'bad',
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks' ) ),
			),
			'block that is not an object, beside a shared style variation' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => array( 'core/button' => 'bad' ),
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks', 'core/button' ) ),
			),
			'block style variations that are not an object, beside a shared style variation' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => array( 'core/button' => array( 'variations' => 'bad' ) ),
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks', 'core/button', 'variations' ) ),
			),
			'block style variation that is null, beside a shared one' => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => array( 'core/button' => array( 'variations' => array( 'outline' => null ) ) ),
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks', 'core/button', 'variations', 'outline' ) ),
			),
			'settings that is null'                      => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => null,
				),
				array( 'theme_json_expected_object', array( 'settings' ) ),
			),
			'styles that is null'                        => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => null,
				),
				array( 'theme_json_expected_object', array( 'styles' ) ),
			),
			'preset list that is null'                   => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'color' => array( 'palette' => null ) ),
				),
				array( 'theme_json_expected_array', array( 'settings', 'color', 'palette' ) ),
			),
			'origin-keyed preset list that is null'      => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'color' => array( 'palette' => array( 'theme' => null ) ) ),
				),
				array( 'theme_json_expected_array', array( 'settings', 'color', 'palette', 'theme' ) ),
			),
			'origin-keyed preset list that is not an array' => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'color' => array( 'palette' => array( 'theme' => 'bad' ) ) ),
				),
				array( 'theme_json_expected_array', array( 'settings', 'color', 'palette', 'theme' ) ),
			),
			'block style variation value that is null'   => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'variations' => array( 'outline' => array( 'color' => array( 'text' => 'red' ) ) ),
						'blocks'     => array(
							'core/button' => array( 'variations' => array( 'outline' => array( 'color' => null ) ) ),
						),
					),
				),
				array( 'theme_json_expected_object', array( 'styles', 'blocks', 'core/button', 'variations', 'outline', 'color' ) ),
			),
			'string where an object is expected'         => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array( 'color' => 'red' ),
				),
				array( 'theme_json_expected_object', array( 'styles', 'color' ) ),
			),
			'non-boolean for a boolean setting'          => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'lightbox' => array( 'enabled' => 'yes' ) ),
				),
				array( 'theme_json_expected_boolean', array( 'settings', 'lightbox', 'enabled' ) ),
			),
			'styles that is not an object'               => array(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => 'none',
				),
				array( 'theme_json_expected_object', array( 'styles' ) ),
			),
			'preset item that is not an object'          => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'color' => array( 'palette' => array( 'red' ) ) ),
				),
				array( 'theme_json_expected_object', array( 'settings', 'color', 'palette', 0 ) ),
			),
			'preset slug that is not a string or number' => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'typography' => array(
							'fontSizes' => array(
								array(
									'slug' => array( 'small' ),
									'name' => 'Small',
									'size' => '12px',
								),
							),
						),
					),
				),
				array( 'theme_json_expected_scalar', array( 'settings', 'typography', 'fontSizes', 0, 'slug' ) ),
			),
			'origin-keyed preset item that is not an object' => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'blocks' => array(
							'core/paragraph' => array( 'color' => array( 'palette' => array( 'custom' => array( 'red' ) ) ) ),
						),
					),
				),
				array( 'theme_json_expected_object', array( 'settings', 'blocks', 'core/paragraph', 'color', 'palette', 'custom', 0 ) ),
			),
			'viewport breakpoint replaced by defaults'   => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'viewport' => array( 'mobile' => '50%' ) ),
				),
				array( 'theme_json_invalid_viewport', array( 'settings', 'viewport' ) ),
			),
			'viewport that is not an object'             => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array( 'viewport' => '480px' ),
				),
				array( 'theme_json_expected_object', array( 'settings', 'viewport' ) ),
			),
			'viewport with an unknown breakpoint'        => array(
				array(
					'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'settings' => array(
						'viewport' => array(
							'mobile'  => '480px',
							'desktop' => '1200px',
						),
					),
				),
				array( 'theme_json_unknown_key', array( 'settings', 'viewport', 'desktop' ) ),
			),
		);
	}

	/**
	 * @dataProvider data_dropped_values_are_reported
	 *
	 * @param array $theme_json Structure with one invalid value.
	 * @param array $expected   The expected code and path.
	 */
	public function test_dropped_values_are_reported( $theme_json, $expected ) {
		$diagnostics = gutenberg_validate_theme_json( $theme_json );

		$this->assertCount( 1, $diagnostics, 'Exactly one diagnostic is expected: ' . wp_json_encode( $diagnostics ) );
		$this->assertSame( $expected, array( $diagnostics[0]['code'], $diagnostics[0]['path'] ) );
		$this->assertSame( array( 'code', 'path', 'message' ), array_keys( $diagnostics[0] ) );
		$this->assertNotSame( '', $diagnostics[0]['message'] );
	}

	/**
	 * @dataProvider data_dropped_values_are_reported
	 *
	 * @param array $theme_json Structure with one invalid value.
	 */
	public function test_collecting_diagnostics_does_not_change_the_sanitized_output( $theme_json ) {
		$valid_block_names   = array( 'core/button', 'core/paragraph' );
		$valid_element_names = array_keys( WP_Theme_JSON_Gutenberg::ELEMENTS );
		$valid_variations    = array( 'core/button' => array( 'outline' ) );
		$while_collecting    = null;

		$not_collecting = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, $valid_block_names, $valid_element_names, $valid_variations );
		WP_Theme_JSON_Sanitizer_Gutenberg::collect(
			static function () use ( &$while_collecting, $theme_json, $valid_block_names, $valid_element_names, $valid_variations ) {
				$while_collecting = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, $valid_block_names, $valid_element_names, $valid_variations );
			}
		);

		$this->assertSame( $not_collecting, $while_collecting );
	}

	public function test_numeric_variation_beside_an_unregistered_name_keeps_the_same_sanitized_output() {
		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'variations' => array(
							'2026'            => array(
								'color'     => array( 'text' => 'red' ),
								'invention' => true,
							),
							'not-a-variation' => array(),
						),
					),
				),
			),
		);
		// Numeric style names become integer keys in block metadata before array_keys() collects them.
		$valid_variations = array( 'core/button' => array( 2026 ) );
		$not_collecting   = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, array( 'core/button' ), array(), $valid_variations );
		$while_collecting = null;
		$diagnostics      = WP_Theme_JSON_Sanitizer_Gutenberg::collect(
			static function () use ( &$while_collecting, $theme_json, $valid_variations ) {
				$while_collecting = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, array( 'core/button' ), array(), $valid_variations );
			}
		);

		$expected = $theme_json;
		unset(
			$expected['styles']['blocks']['core/button']['variations']['2026']['invention'],
			$expected['styles']['blocks']['core/button']['variations']['not-a-variation']
		);
		$this->assertSame( $expected, $not_collecting );
		$this->assertSame( $not_collecting, $while_collecting );
		$this->assertCount( 2, $diagnostics );
		$paths = array_column( $diagnostics, 'path', 'code' );
		$this->assertSame( array( 'styles', 'blocks', 'core/button', 'variations', 2026, 'invention' ), $paths['theme_json_unknown_key'] );
		$this->assertSame( array( 'styles', 'blocks', 'core/button', 'variations', 'not-a-variation' ), $paths['theme_json_unregistered_variation'] );
	}

	public function test_each_structure_reports_its_own_unknown_key() {
		$theme_json  = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array( 'invention' => true ),
		);
		$diagnostics = WP_Theme_JSON_Sanitizer_Gutenberg::collect(
			static function () use ( $theme_json ) {
				new WP_Theme_JSON_Gutenberg( $theme_json );
				new WP_Theme_JSON_Gutenberg( $theme_json );
			}
		);

		$this->assertSame( array( 'theme_json_unknown_key', 'theme_json_unknown_key' ), array_column( $diagnostics, 'code' ) );
	}

	public function test_variation_named_css_is_sanitized() {
		$theme_json = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array(
				'blocks' => array(
					'core/button' => array(
						'variations' => array(
							'css' => array(
								'color'     => array( 'text' => 'red' ),
								'invention' => true,
							),
						),
					),
				),
			),
		);
		$expected   = $theme_json;
		unset( $expected['styles']['blocks']['core/button']['variations']['css']['invention'] );

		$this->assertSame( $expected, WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, array( 'core/button' ), array(), array( 'core/button' => array( 'css' ) ) ) );
	}

	public function test_nothing_is_collected_outside_collect() {
		$outside = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( array( 'invention' => true ), array(), array(), array() );
		$inside  = WP_Theme_JSON_Sanitizer_Gutenberg::collect( static function () {} );

		$this->assertSame( array(), $outside );
		$this->assertSame( array(), $inside, 'A drop before collect() must not leak into a later collection.' );
	}

	public function test_unknown_code_is_reported_as_incorrect_usage() {
		$this->setExpectedIncorrectUsage( 'WP_Theme_JSON_Sanitizer_Gutenberg::get_diagnostic_message' );

		$diagnostics = WP_Theme_JSON_Sanitizer_Gutenberg::collect(
			static function () {
				WP_Theme_JSON_Sanitizer_Gutenberg::add_diagnostic( 'theme_json_not_a_code', array( 'styles' ) );
			}
		);

		$this->assertSame( '', $diagnostics[0]['message'] );
	}

	public function test_collect_restores_state_after_an_exception() {
		try {
			WP_Theme_JSON_Sanitizer_Gutenberg::collect(
				static function () {
					WP_Theme_JSON_Sanitizer_Gutenberg::add_diagnostic( 'theme_json_unknown_key', array( 'boom' ) );
					throw new RuntimeException( 'boom' );
				}
			);
		} catch ( RuntimeException $e ) {
			// Expected.
		}

		$this->assertSame( array(), WP_Theme_JSON_Sanitizer_Gutenberg::collect( static function () {} ) );
	}

	/**
	 * @dataProvider data_non_array_input
	 *
	 * @param mixed $input Input that is not an associative array.
	 */
	public function test_non_object_input_is_reported_and_nothing_else( $input ) {
		$diagnostics = gutenberg_validate_theme_json( $input );

		$this->assertCount( 1, $diagnostics );
		$this->assertSame( 'theme_json_expected_object', $diagnostics[0]['code'] );
		$this->assertSame( array(), $diagnostics[0]['path'] );
	}

	/**
	 * @return array[]
	 */
	public function data_non_array_input() {
		return array(
			'decoded object' => array( json_decode( '{"version":3,"styles":{"color":"red"}}' ) ),
			'empty object'   => array( new stdClass() ),
			'string'         => array( 'not a structure' ),
			'null'           => array( null ),
			'boolean'        => array( false ),
			'number'         => array( 1 ),
		);
	}

	/**
	 * @dataProvider data_css_that_is_not_a_string
	 *
	 * @param array $path Path to the `css` value.
	 */
	public function test_css_that_is_not_a_string_is_reported_and_kept( $path ) {
		$css        = array( 'body { margin: 0 }' );
		$theme_json = array( 'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA );
		_wp_array_set( $theme_json, $path, $css );
		$diagnostics = gutenberg_validate_theme_json( $theme_json );
		$raw_data    = ( new WP_Theme_JSON_Gutenberg( $theme_json ) )->get_raw_data();

		$this->assertCount( 1, $diagnostics );
		$this->assertSame( array( 'theme_json_expected_string', $path ), array( $diagnostics[0]['code'], $diagnostics[0]['path'] ) );
		$this->assertSame( $css, _wp_array_get( $raw_data, $path ) );
	}

	/**
	 * @return array[]
	 */
	public function data_css_that_is_not_a_string() {
		return array(
			'root styles'      => array( array( 'styles', 'css' ) ),
			'styles for block' => array( array( 'styles', 'blocks', 'core/button', 'css' ) ),
		);
	}

	/**
	 * @dataProvider data_nested_objects
	 *
	 * @param array $theme_json Structure that contains a PHP object.
	 * @param array $expected   The expected code and path.
	 */
	public function test_php_object_inside_the_structure_is_reported( $theme_json, $expected ) {
		$diagnostics = gutenberg_validate_theme_json( $theme_json );

		$this->assertCount( 1, $diagnostics, 'Exactly one diagnostic is expected: ' . wp_json_encode( $diagnostics ) );
		$this->assertSame( $expected, array( $diagnostics[0]['code'], $diagnostics[0]['path'] ) );
	}

	/**
	 * @return array[]
	 */
	public function data_nested_objects() {
		$cases = array(
			'settings'                           => array( 3, array( 'settings' ) ),
			'settings in version 1'              => array( 1, array( 'settings' ) ),
			'typography settings in version 2'   => array( 2, array( 'settings', 'typography' ) ),
			'color palette'                      => array( 3, array( 'settings', 'color', 'palette' ), 'theme_json_expected_array' ),
			'styles'                             => array( 3, array( 'styles' ) ),
			'block styles'                       => array( 3, array( 'styles', 'blocks' ) ),
			'styles for one block'               => array( 3, array( 'styles', 'blocks', 'core/button' ) ),
			'style variations for one block'     => array( 3, array( 'styles', 'blocks', 'core/button', 'variations' ) ),
			'shared style variations'            => array( 3, array( 'styles', 'variations' ) ),
			'preset slug, which can be a number' => array( 3, array( 'settings', 'color', 'palette', 0, 'slug' ), 'theme_json_expected_scalar' ),
		);

		return array_map(
			static function ( $test_case ) {
				list( $version, $path ) = $test_case;
				$theme_json             = array( 'version' => $version );
				_wp_array_set( $theme_json, $path, new stdClass() );
				return array( $theme_json, array( $test_case[2] ?? 'theme_json_expected_object', $path ) );
			},
			$cases
		);
	}

	/**
	 * @dataProvider data_empty_shared_variations
	 *
	 * @param array $styles Styles with an absent, empty or invalid shared variation container.
	 * @param array $codes  Expected diagnostic codes.
	 */
	public function test_empty_shared_variations_are_reported_by_type( $styles, $codes ) {
		$kept_styles = array(
			'color'  => array( 'text' => 'red' ),
			'blocks' => array(
				'core/button' => array( 'variations' => array( 'outline' => array( 'color' => array( 'text' => 'blue' ) ) ) ),
			),
		);
		$theme_json  = array(
			'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
			'styles'  => array_merge( $kept_styles, $styles ),
		);
		$diagnostics = gutenberg_validate_theme_json( $theme_json );

		$this->assertSame( $codes, array_column( $diagnostics, 'code' ) );
		foreach ( $diagnostics as $diagnostic ) {
			$this->assertSame( array( 'styles', 'variations' ), $diagnostic['path'] );
		}

		$not_collecting   = new WP_Theme_JSON_Gutenberg( $theme_json );
		$while_collecting = null;
		WP_Theme_JSON_Sanitizer_Gutenberg::collect(
			static function () use ( &$while_collecting, $theme_json ) {
				$while_collecting = ( new WP_Theme_JSON_Gutenberg( $theme_json ) )->get_raw_data();
			}
		);

		$this->assertSame(
			array(
				'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'styles'  => $kept_styles,
			),
			$not_collecting->get_raw_data()
		);
		$this->assertSame( $not_collecting->get_raw_data(), $while_collecting );
	}

	/**
	 * @return array[]
	 */
	public function data_empty_shared_variations() {
		$invalid = array( 'theme_json_expected_object' );

		return array(
			'absent'       => array( array(), array() ),
			'empty object' => array( array( 'variations' => array() ), array() ),
			'false'        => array( array( 'variations' => false ), $invalid ),
			'empty string' => array( array( 'variations' => '' ), $invalid ),
			'null'         => array( array( 'variations' => null ), $invalid ),
			'zero'         => array( array( 'variations' => 0 ), $invalid ),
			'zero string'  => array( array( 'variations' => '0' ), $invalid ),
		);
	}

	public function test_missing_version_is_reported_and_nothing_else() {
		$diagnostics = gutenberg_validate_theme_json(
			array(
				'styles' => array( 'invention' => array() ),
			)
		);

		$this->assertCount( 1, $diagnostics );
		$this->assertSame( 'theme_json_missing_version', $diagnostics[0]['code'] );
		$this->assertSame( array(), $diagnostics[0]['path'] );
	}

	public function test_registered_values_produce_no_diagnostics() {
		$diagnostics = gutenberg_validate_theme_json(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'lightbox' => array( 'enabled' => true ),
					'viewport' => array(
						'tablet' => '782px',
						'mobile' => '480px',
					),
					'blocks'   => array(
						'core/paragraph' => array( 'color' => array( 'text' => false ) ),
					),
				),
				'styles'   => array(
					'color'      => array( 'text' => 'var:preset|color|primary' ),
					'elements'   => array( 'link' => array( ':hover' => array( 'color' => array( 'text' => 'red' ) ) ) ),
					'blocks'     => array(
						'core/button' => array(
							'variations' => array(
								'outline' => array( 'color' => array( 'text' => 'red' ) ),
							),
						),
					),
					'variations' => array(
						'outline' => array( 'color' => array( 'background' => 'blue' ) ),
					),
				),
			)
		);

		$this->assertSame( array(), $diagnostics );
	}

	public function test_core_theme_json_produces_no_diagnostics() {
		$theme_json = json_decode( file_get_contents( dirname( __DIR__ ) . '/lib/theme.json' ), true );

		$this->assertIsArray( $theme_json, 'lib/theme.json must be valid JSON.' );
		$this->assertSame( array(), gutenberg_validate_theme_json( $theme_json ) );
	}

	/**
	 * The block theme fixtures. Some fixtures use blocks and block style variations that only
	 * specific tests register, so those two diagnostic codes are allowed.
	 *
	 * @return array[]
	 */
	public function data_fixture_theme_json_files() {
		$cases = array();
		foreach ( glob( __DIR__ . '/data/themedir1/block-theme*/theme.json' ) as $file ) {
			$cases[ basename( dirname( $file ) ) ] = array( $file );
		}

		return $cases;
	}

	/**
	 * @dataProvider data_fixture_theme_json_files
	 *
	 * @param string $file Path to a fixture theme.json file.
	 */
	public function test_fixture_theme_json_files_only_report_unregistered_names( $file ) {
		$theme_json = json_decode( file_get_contents( $file ), true );

		$this->assertIsArray( $theme_json, 'Fixture must be valid JSON.' );

		$codes = array_column( gutenberg_validate_theme_json( $theme_json ), 'code' );

		$this->assertSame( array(), array_diff( $codes, array( 'theme_json_unregistered_block', 'theme_json_unregistered_variation' ) ) );
	}

	/**
	 * Sanitizes a structure with the core/image block registered and returns its `settings`.
	 *
	 * @param array $theme_json Structure to sanitize.
	 * @return array The sanitized `settings`, or an empty array.
	 */
	private function sanitize_settings( $theme_json ) {
		$sanitized = WP_Theme_JSON_Sanitizer_Gutenberg::sanitize( $theme_json, array( 'core/image' ), array_keys( WP_Theme_JSON_Gutenberg::ELEMENTS ), array() );

		return $sanitized['settings'] ?? array();
	}

	/**
	 * @covers WP_Theme_JSON_Sanitizer_Gutenberg::remove_keys_not_in_schema
	 */
	public function test_sanitize_preserves_boolean_values_when_schema_expects_boolean() {
		$settings = $this->sanitize_settings(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'lightbox' => array(
						'enabled'      => true,
						'allowEditing' => false,
					),
				),
			)
		);

		$this->assertTrue( $settings['lightbox']['enabled'] );
		$this->assertFalse( $settings['lightbox']['allowEditing'] );
	}

	/**
	 * @covers WP_Theme_JSON_Sanitizer_Gutenberg::remove_keys_not_in_schema
	 */
	public function test_sanitize_removes_non_boolean_values_when_schema_expects_boolean() {
		$settings = $this->sanitize_settings(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'lightbox' => array(
						'enabled'      => 'not-a-boolean',
						'allowEditing' => 123,
					),
				),
			)
		);

		$this->assertArrayNotHasKey( 'enabled', $settings['lightbox'] ?? array() );
		$this->assertArrayNotHasKey( 'allowEditing', $settings['lightbox'] ?? array() );
	}

	/**
	 * @covers WP_Theme_JSON_Sanitizer_Gutenberg::remove_keys_not_in_schema
	 */
	public function test_sanitize_preserves_boolean_values_in_block_settings() {
		$settings = $this->sanitize_settings(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/image' => array(
							'lightbox' => array(
								'enabled'      => true,
								'allowEditing' => false,
							),
						),
					),
				),
			)
		);

		$this->assertTrue( $settings['blocks']['core/image']['lightbox']['enabled'] );
		$this->assertFalse( $settings['blocks']['core/image']['lightbox']['allowEditing'] );
	}

	/**
	 * @covers WP_Theme_JSON_Sanitizer_Gutenberg::remove_keys_not_in_schema
	 */
	public function test_sanitize_removes_non_boolean_values_in_block_settings() {
		$settings = $this->sanitize_settings(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'blocks' => array(
						'core/image' => array(
							'lightbox' => array(
								'enabled'      => 'string-value',
								'allowEditing' => array( 'not', 'a', 'boolean' ),
							),
						),
					),
				),
			)
		);

		$lightbox = $settings['blocks']['core/image']['lightbox'] ?? array();
		$this->assertArrayNotHasKey( 'enabled', $lightbox );
		$this->assertArrayNotHasKey( 'allowEditing', $lightbox );
	}

	/**
	 * @covers WP_Theme_JSON_Sanitizer_Gutenberg::remove_keys_not_in_schema
	 */
	public function test_sanitize_keeps_any_type_where_the_schema_has_no_type_marker() {
		$settings = $this->sanitize_settings(
			array(
				'version'  => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'settings' => array(
					'appearanceTools' => 'string-value',
					'custom'          => array( 'nested' => 'value' ),
				),
			)
		);

		$this->assertSame( 'string-value', $settings['appearanceTools'] );
		$this->assertSame( array( 'nested' => 'value' ), $settings['custom'] );
	}
}
