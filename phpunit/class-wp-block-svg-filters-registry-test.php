<?php
/**
 * Unit tests covering WP_Block_SVG_Filters_Registry functionality.
 *
 * @package gutenberg
 */
class WP_Block_SVG_Filters_Registry_Test extends WP_UnitTestCase {

	/**
	 * @var WP_Block_SVG_Filters_Registry
	 */
	protected $registry;

	public function set_up() {
		parent::set_up();
		$this->registry = WP_Block_SVG_Filters_Registry::get_instance();
	}

	public function tear_down() {
		foreach ( array( 'test/blur', 'test/grain' ) as $name ) {
			if ( $this->registry->is_registered( $name ) ) {
				$this->registry->unregister( $name );
			}
		}
		parent::tear_down();
	}

	public function test_register_returns_the_filter() {
		$filter = register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
				'attributes' => array( 'x' => '-10%' ),
			)
		);

		$this->assertSame(
			array(
				'name'       => 'test/blur',
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
				'attributes' => array(
					'color-interpolation-filters' => 'sRGB',
					'x'                           => '-10%',
				),
			),
			$filter
		);
		$this->assertTrue( $this->registry->is_registered( 'test/blur' ) );
	}

	/**
	 * @dataProvider data_invalid_filters
	 *
	 * @param mixed $name Filter name.
	 * @param array $args Filter arguments.
	 */
	public function test_register_rejects_invalid_filters( $name, $args ) {
		$this->setExpectedIncorrectUsage( 'WP_Block_SVG_Filters_Registry::register' );
		$this->assertFalse( register_block_svg_filter( $name, $args ) );
	}

	public function data_invalid_filters() {
		$args = array(
			'label'      => 'Blur',
			'primitives' => '<feGaussianBlur stdDeviation="4" />',
		);
		return array(
			'no namespace'      => array( 'blur', $args ),
			'uppercase name'    => array( 'test/Blur', $args ),
			'not a string'      => array( 42, $args ),
			'missing label'     => array( 'test/blur', array( 'primitives' => $args['primitives'] ) ),
			'missing primitive' => array( 'test/blur', array( 'label' => 'Blur' ) ),
		);
	}

	public function test_register_rejects_a_registered_name() {
		register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
			)
		);

		$this->setExpectedIncorrectUsage( 'WP_Block_SVG_Filters_Registry::register' );
		$this->assertFalse(
			register_block_svg_filter(
				'test/blur',
				array(
					'label'      => 'Other blur',
					'primitives' => '<feGaussianBlur stdDeviation="8" />',
				)
			)
		);
	}

	public function test_register_drops_invalid_attributes() {
		$filter = register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
				'attributes' => array(
					'id'               => 'other-id',
					'onload'           => 'alert(1)',
					'x" onload="alert' => '1',
					'width'            => array( '120%' ),
					'filterUnits'      => 'userSpaceOnUse',
				),
			)
		);

		$this->assertSame(
			array(
				'color-interpolation-filters' => 'sRGB',
				'filterUnits'                 => 'userSpaceOnUse',
			),
			$filter['attributes']
		);
	}

	public function test_get_all_registered_keeps_registration_order() {
		register_block_svg_filter(
			'test/grain',
			array(
				'label'      => 'Grain',
				'primitives' => '<feTurbulence baseFrequency="0.7" />',
			)
		);
		register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
			)
		);

		$this->assertSame(
			array( 'test/grain', 'test/blur' ),
			wp_list_pluck( $this->registry->get_all_registered(), 'name' )
		);
	}

	public function test_unregister() {
		register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
			)
		);

		$this->assertSame( 'test/blur', unregister_block_svg_filter( 'test/blur' )['name'] );
		$this->assertFalse( $this->registry->is_registered( 'test/blur' ) );
		$this->assertNull( $this->registry->get_registered( 'test/blur' ) );
	}

	public function test_unregister_rejects_an_unknown_name() {
		$this->setExpectedIncorrectUsage( 'WP_Block_SVG_Filters_Registry::unregister' );
		$this->assertFalse( unregister_block_svg_filter( 'test/unknown' ) );
	}

	public function test_get_filter_markup() {
		$filter = register_block_svg_filter(
			'test/blur',
			array(
				'label'      => 'Blur',
				'primitives' => '<feGaussianBlur stdDeviation="4" />',
				'attributes' => array( 'x' => '"-10%' ),
			)
		);

		$this->assertSame(
			'<filter id="wp-svg-filter-test-blur" color-interpolation-filters="sRGB" x="&quot;-10%"><feGaussianBlur stdDeviation="4" /></filter>',
			WP_Block_SVG_Filters_Registry::get_filter_markup( $filter )
		);
	}
}
