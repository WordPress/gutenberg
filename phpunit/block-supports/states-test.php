<?php
/**
 * Tests the states block support.
 *
 * @package gutenberg
 */

class WP_Block_Supports_States_Test extends WP_UnitTestCase {
	/**
	 * @var string|null
	 */
	private $test_block_name;

	public function set_up() {
		parent::set_up();
		$this->test_block_name = null;
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
	}

	public function tear_down() {
		if ( $this->test_block_name ) {
			unregister_block_type( $this->test_block_name );
		}
		$this->test_block_name = null;
		WP_Style_Engine_CSS_Rules_Store_Gutenberg::remove_all_stores();
		parent::tear_down();
	}

	/**
	 * Registers a block for tests when the block is not already registered.
	 *
	 * @param string $block_name Block name.
	 * @param array  $selectors  Optional block selectors (e.g. `['root' => '.foo .bar']`).
	 * @param array  $supports   Optional block supports.
	 * @return WP_Block_Type
	 */
	private function ensure_block_registered( $block_name, $selectors = array(), $supports = array() ) {
		$registered_block = WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
		if ( $registered_block ) {
			return $registered_block;
		}

		$this->test_block_name = $block_name;
		$args                  = array(
			'api_version' => 3,
			'attributes'  => array(
				'style' => array( 'type' => 'object' ),
			),
		);
		if ( ! empty( $selectors ) ) {
			$args['selectors'] = $selectors;
		}
		if ( ! empty( $supports ) ) {
			$args['supports'] = $supports;
		}
		register_block_type( $block_name, $args );

		return WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
	}

	/**
	 * Mirrors the CSS-building logic in gutenberg_render_block_states_support()
	 * to produce the unique scoped class name for a given map of state => style arrays.
	 * CSS is now registered with the style engine store rather than injected inline.
	 *
	 * @param array  $state_styles Map of state to style array (e.g. `[':hover' => ['color' => [...]]]`).
	 * @param string $block_name   Block name.
	 * @return array { unique_class: string }
	 */
	private function build_expected_state_output( $state_styles, $block_name = 'core/navigation-link' ) {
		$block_type = WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
		$css_rules  = gutenberg_get_block_state_style_rules( $state_styles, $block_type );

		return array(
			'unique_class' => gutenberg_get_block_state_unique_class( $block_name, $css_rules ),
		);
	}

	/**
	 * Tests that fallback border-style declarations are added after CSS generation.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_fallback_border_styles
	 */
	public function test_adds_fallback_border_style_declarations() {
		$actual = gutenberg_get_state_declarations_with_fallback_border_styles(
			array(
				'border-color'     => '#000000',
				'border-top-width' => '2px',
			)
		);

		$this->assertSame(
			array(
				'border-color'     => '#000000',
				'border-top-width' => '2px',
				'border-style'     => 'solid',
				'border-top-style' => 'solid',
			),
			$actual
		);
	}

	/**
	 * Tests that authored border-style declarations are preserved.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_fallback_border_styles
	 */
	public function test_preserves_authored_border_style_declarations() {
		$actual = gutenberg_get_state_declarations_with_fallback_border_styles(
			array(
				'border-color'      => '#000000',
				'border-style'      => 'dashed !important',
				'border-left-width' => '2px',
			)
		);

		$this->assertSame(
			array(
				'border-color'      => '#000000',
				'border-style'      => 'dashed !important',
				'border-left-width' => '2px',
			),
			$actual
		);
	}

	/**
	 * Tests that background-image reset is added when a state sets a solid background-color.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_background_resets
	 */
	public function test_adds_background_image_reset_for_solid_background_color() {
		$actual = gutenberg_get_state_declarations_with_background_resets(
			array(
				'background-color' => '#ff0000 !important',
			)
		);

		$this->assertSame(
			array(
				'background-color' => '#ff0000 !important',
				'background-image' => 'unset',
			),
			$actual
		);
	}

	/**
	 * Tests that a state escaping a text clip stops the inherited gradient painting.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 */
	public function test_text_clip_escape_unsets_the_background_image_when_a_state_escapes_a_text_clip() {
		$actual = gutenberg_get_state_text_clip_escape(
			array( 'background' => array( 'backgroundClip' => 'border-box' ) ),
			'text'
		);

		$this->assertSame( array( 'background-image' => 'unset' ), $actual );
	}

	/**
	 * Tests that a background the state paints itself is kept.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 * @covers ::gutenberg_get_state_text_fill_reset
	 * @covers ::gutenberg_state_paints_own_background
	 *
	 * @dataProvider data_state_styles_that_paint_their_own_background
	 *
	 * @param array $state_style State style object.
	 */
	public function test_text_clip_helpers_add_nothing_when_the_state_paints_its_own_background( $state_style ) {
		$this->assertSame( array(), gutenberg_get_state_text_clip_escape( $state_style, 'text' ), 'Expected no text clip escape.' );
		$this->assertSame( array(), gutenberg_get_state_text_fill_reset( $state_style ), 'Expected no text fill reset.' );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_state_styles_that_paint_their_own_background() {
		$color = array( 'text' => '#ff0000' );

		return array(
			'background gradient' => array(
				array(
					'color'      => $color,
					'background' => array(
						'backgroundClip' => 'padding-box',
						'gradient'       => 'linear-gradient(135deg, #ff0000, #0000ff)',
					),
				),
			),
			'background image'    => array(
				array(
					'color'      => $color,
					'background' => array(
						'backgroundClip'  => 'padding-box',
						'backgroundImage' => array( 'url' => 'image.png' ),
					),
				),
			),
			'color gradient'      => array(
				array(
					'color'      => array_merge( $color, array( 'gradient' => 'linear-gradient(135deg, #ff0000, #0000ff)' ) ),
					'background' => array( 'backgroundClip' => 'padding-box' ),
				),
			),
			'gradient, no clip'   => array(
				array(
					'color'      => $color,
					'background' => array( 'gradient' => 'linear-gradient(135deg, #ff0000, #0000ff)' ),
				),
			),
		);
	}

	/**
	 * Tests that a box clip is left alone when nothing below it clips to text.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 *
	 * @dataProvider data_base_clips_that_are_not_text
	 *
	 * @param string $base_clip Background clip the state layers over.
	 */
	public function test_text_clip_escape_adds_nothing_without_a_base_text_clip( $base_clip ) {
		$actual = gutenberg_get_state_text_clip_escape(
			array( 'background' => array( 'backgroundClip' => 'padding-box' ) ),
			$base_clip
		);

		$this->assertSame( array(), $actual );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_base_clips_that_are_not_text() {
		return array(
			'no base clip' => array( '' ),
			'border-box'   => array( 'border-box' ),
		);
	}

	/**
	 * Tests that an empty state clip of any type counts as no clip.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 * @covers ::gutenberg_get_state_text_fill_reset
	 *
	 * @dataProvider data_empty_state_clips
	 *
	 * @param mixed $state_clip Background clip set by the state.
	 */
	public function test_text_clip_helpers_treat_an_empty_state_clip_as_no_clip( $state_clip ) {
		$state_style = array(
			'color'      => array( 'text' => '#ff0000' ),
			'background' => array( 'backgroundClip' => $state_clip ),
		);

		$this->assertSame( array(), gutenberg_get_state_text_clip_escape( $state_style, 'text' ), 'Expected no text clip escape.' );
		$this->assertSame(
			array( '-webkit-text-fill-color' => 'currentColor' ),
			gutenberg_get_state_text_fill_reset( $state_style ),
			'Expected the text fill reset.'
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_empty_state_clips() {
		return array(
			'false'        => array( false ),
			'zero'         => array( 0 ),
			'zero string'  => array( '0' ),
			'empty string' => array( '' ),
			'empty array'  => array( array() ),
		);
	}

	/**
	 * Tests that an invalid state clip over a base text clip does not unset the gradient.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 */
	public function test_text_clip_escape_ignores_an_invalid_state_clip() {
		$actual = gutenberg_get_state_text_clip_escape(
			array( 'background' => array( 'backgroundClip' => 'borderbox' ) ),
			'text'
		);

		$this->assertSame( array(), $actual );
	}

	/**
	 * Tests that a text color with an invalid state clip gets its fill back.
	 *
	 * @covers ::gutenberg_get_state_text_fill_reset
	 */
	public function test_text_fill_reset_ignores_an_invalid_state_clip() {
		$actual = gutenberg_get_state_text_fill_reset(
			array(
				'color'      => array( 'text' => '#ff0000' ),
				'background' => array( 'backgroundClip' => 'borderbox' ),
			)
		);

		$this->assertSame( array( '-webkit-text-fill-color' => 'currentColor' ), $actual );
	}

	/**
	 * Tests that a state without its own clip, or keeping the text clip, needs no escape.
	 *
	 * @covers ::gutenberg_get_state_text_clip_escape
	 */
	public function test_text_clip_escape_adds_nothing_when_the_state_keeps_the_text_clip() {
		$this->assertSame(
			array(),
			gutenberg_get_state_text_clip_escape( array( 'background' => array( 'backgroundClip' => 'text' ) ), 'text' ),
			'Expected no escape for a state that also clips to text.'
		);
		$this->assertSame(
			array(),
			gutenberg_get_state_text_clip_escape( array( 'color' => array( 'text' => '#ff0000' ) ), 'text' ),
			'Expected no escape for a state without a clip.'
		);
	}

	/**
	 * Tests that a text color set without a clip gets its fill back.
	 *
	 * @covers ::gutenberg_get_state_text_fill_reset
	 */
	public function test_text_fill_reset_refills_a_text_color() {
		$actual = gutenberg_get_state_text_fill_reset( array( 'color' => array( 'text' => '#ff0000' ) ) );

		$this->assertSame( array( '-webkit-text-fill-color' => 'currentColor' ), $actual );
	}

	/**
	 * Tests that the fill is left to the style engine when the state sets its own clip.
	 *
	 * @covers ::gutenberg_get_state_text_fill_reset
	 */
	public function test_text_fill_reset_adds_nothing_when_the_state_sets_its_own_clip() {
		$state_style = array(
			'color'      => array( 'text' => '#ff0000' ),
			'background' => array( 'backgroundClip' => 'text' ),
		);

		$this->assertSame( array(), gutenberg_get_state_text_fill_reset( $state_style ) );
	}

	/**
	 * Tests that the fill is left alone when the state sets no text color.
	 *
	 * @covers ::gutenberg_get_state_text_fill_reset
	 */
	public function test_text_fill_reset_adds_nothing_without_a_text_color() {
		$this->assertSame( array(), gutenberg_get_state_text_fill_reset( array( 'color' => array( 'background' => '#ff0000' ) ) ) );
	}

	/**
	 * Tests that a block state escapes its base text clip.
	 *
	 * @covers ::gutenberg_add_block_state_style_rule
	 */
	public function test_block_state_rule_escapes_a_base_text_clip() {
		$css_rules = array();

		gutenberg_add_block_state_style_rule(
			$css_rules,
			':hover',
			'.wp-block-test',
			array( 'background' => array( 'backgroundClip' => 'border-box' ) ),
			null,
			array( 'background' => array( 'backgroundClip' => 'text' ) )
		);

		$this->assertSame( 'unset', $css_rules[0]['declarations']['background-image'] ?? null );
	}

	/**
	 * Tests that a block state text color gets its fill back over a base box clip,
	 * since a text clip from global styles cannot be seen from the block.
	 *
	 * @covers ::gutenberg_add_block_state_style_rule
	 */
	public function test_block_state_rule_refills_a_text_color_over_a_base_box_clip() {
		$css_rules = array();

		gutenberg_add_block_state_style_rule(
			$css_rules,
			':hover',
			'.wp-block-test',
			array( 'color' => array( 'text' => '#ff0000' ) ),
			null,
			array( 'background' => array( 'backgroundClip' => 'border-box' ) )
		);

		$declarations = $css_rules[0]['declarations'];
		$this->assertSame( 'currentColor', $declarations['-webkit-text-fill-color'] ?? null, 'Expected the text fill reset.' );
		$this->assertArrayNotHasKey( 'background-image', $declarations, 'Expected no text clip escape.' );
	}

	/**
	 * Tests that a block instance over its own box clip still paints a state's
	 * text color, since a text clip from global styles may sit below it.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_instance_adds_text_fill_reset_over_a_box_clip() {
		$this->ensure_block_registered(
			'core/paragraph',
			array(),
			array( 'background' => array( 'backgroundClip' => true ) )
		);

		$block = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'style' => array(
					'background' => array( 'backgroundClip' => 'border-box' ),
					'@mobile'    => array(
						'color' => array( 'text' => '#00ff00' ),
					),
				),
			),
		);

		gutenberg_render_block_states_support( '<p>Text</p>', $block );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString( 'color:#00ff00 !important;-webkit-text-fill-color:currentColor !important;', $actual_stylesheet );
		$this->assertStringNotContainsString( 'background-image', $actual_stylesheet );
	}

	/**
	 * Renders a block instance over the given Global Styles for its block type.
	 *
	 * @param string $block_name     Block name.
	 * @param array  $global_styles  Global Styles for the block type.
	 * @param array  $instance_style The instance's `style` attribute.
	 * @param string $markup         Block markup.
	 * @param string $class_name     Optional block class name.
	 * @return string Generated block-supports stylesheet.
	 */
	private function get_stylesheet_over_global_styles( $block_name, $global_styles, $instance_style, $markup, $class_name = '' ) {
		$block_type = $this->ensure_block_registered(
			$block_name,
			array(),
			array( 'background' => array( 'backgroundClip' => true ) )
		);
		$supports   = $block_type->supports;

		$block_type->supports['background']['backgroundClip'] = true;

		$filter = static function ( $theme_json ) use ( $block_name, $global_styles ) {
			return $theme_json->update_with(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array( $block_name => $global_styles ),
					),
				)
			);
		};

		add_filter( 'wp_theme_json_data_theme', $filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			$block = array(
				'blockName' => $block_name,
				'attrs'     => array(
					'className' => $class_name,
					'style'     => $instance_style,
				),
			);

			gutenberg_render_block_states_support( $markup, $block );

			return gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );
		} finally {
			$block_type->supports = $supports;
			remove_filter( 'wp_theme_json_data_theme', $filter );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}
	}

	/**
	 * Renders a Paragraph with a mobile box clip over the given Global Styles
	 * for Paragraph.
	 *
	 * @param array  $paragraph_styles Global Styles for Paragraph.
	 * @param string $class_name       Optional block class name.
	 * @return string Generated block-supports stylesheet.
	 */
	private function get_box_clip_over_global_styles_stylesheet( $paragraph_styles, $class_name = '' ) {
		return $this->get_stylesheet_over_global_styles(
			'core/paragraph',
			$paragraph_styles,
			array(
				'@mobile' => array(
					'background' => array( 'backgroundClip' => 'border-box' ),
				),
			),
			'<p>Text</p>',
			$class_name
		);
	}

	/**
	 * Tests that a block instance state escapes a text clip set for its block
	 * type in Global Styles.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_instance_state_escapes_a_global_styles_text_clip() {
		$actual_stylesheet = $this->get_box_clip_over_global_styles_stylesheet(
			array(
				'background' => array(
					'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
					'backgroundClip' => 'text',
				),
			)
		);

		$this->assertStringContainsString( 'background-clip:border-box !important;-webkit-text-fill-color:currentColor !important;background-image:unset !important;', $actual_stylesheet );
	}

	/**
	 * Tests that a block instance state escapes a text clip set by the block
	 * style variation applied to it.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_instance_state_escapes_a_block_style_variation_text_clip() {
		register_block_style(
			'core/paragraph',
			array(
				'name'  => 'flashy',
				'label' => 'Flashy',
			)
		);

		try {
			$actual_stylesheet = $this->get_box_clip_over_global_styles_stylesheet(
				array(
					'variations' => array(
						'flashy' => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
						),
					),
				),
				'is-style-flashy'
			);
		} finally {
			unregister_block_style( 'core/paragraph', 'flashy' );
		}

		$this->assertStringContainsString( 'background-clip:border-box !important;-webkit-text-fill-color:currentColor !important;background-image:unset !important;', $actual_stylesheet );
	}

	/**
	 * Tests that a breakpoint state keeps a gradient Global Styles sets for
	 * the same breakpoint, over a text clip set outside it.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_breakpoint_state_keeps_a_global_styles_gradient_for_the_same_breakpoint() {
		$actual_stylesheet = $this->get_box_clip_over_global_styles_stylesheet(
			array(
				'background' => array(
					'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
					'backgroundClip' => 'text',
				),
				'@mobile'    => array(
					'background' => array(
						'gradient'       => 'linear-gradient(135deg,#11998e,#38ef7d)',
						'backgroundClip' => 'border-box',
					),
				),
			)
		);

		$this->assertStringContainsString( 'background-clip:border-box !important;', $actual_stylesheet );
		$this->assertStringNotContainsString( 'background-image:unset', $actual_stylesheet );
	}

	/**
	 * Tests that a breakpoint state escapes a text clip Global Styles sets
	 * for the same breakpoint.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_breakpoint_state_escapes_a_global_styles_text_clip_for_the_same_breakpoint() {
		$actual_stylesheet = $this->get_box_clip_over_global_styles_stylesheet(
			array(
				'@mobile' => array(
					'background' => array(
						'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
						'backgroundClip' => 'text',
					),
				),
			)
		);

		$this->assertStringContainsString( 'background-image:unset !important;', $actual_stylesheet );
	}

	/**
	 * Tests that a pseudo-state keeps a gradient Global Styles sets for the
	 * same pseudo-state, over a text clip set outside it.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_pseudo_state_keeps_a_global_styles_gradient_for_the_same_pseudo_state() {
		$actual_stylesheet = $this->get_stylesheet_over_global_styles(
			'core/button',
			array(
				'background' => array(
					'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
					'backgroundClip' => 'text',
				),
				':hover'     => array(
					'background' => array(
						'gradient'       => 'linear-gradient(135deg,#11998e,#38ef7d)',
						'backgroundClip' => 'border-box',
					),
				),
			),
			array(
				':hover' => array(
					'background' => array( 'backgroundClip' => 'border-box' ),
				),
			),
			'<div class="wp-block-button"><a class="wp-block-button__link">Click me</a></div>'
		);

		$this->assertStringContainsString( 'background-clip:border-box !important;', $actual_stylesheet );
		$this->assertStringNotContainsString( 'background-image:unset', $actual_stylesheet );
	}

	/**
	 * Tests that a breakpoint pseudo-state keeps a gradient Global Styles
	 * sets for the same breakpoint pseudo-state.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_breakpoint_pseudo_state_keeps_a_global_styles_gradient_for_the_same_state() {
		$actual_stylesheet = $this->get_stylesheet_over_global_styles(
			'core/button',
			array(
				'background' => array(
					'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
					'backgroundClip' => 'text',
				),
				'@mobile'    => array(
					':hover' => array(
						'background' => array(
							'gradient'       => 'linear-gradient(135deg,#11998e,#38ef7d)',
							'backgroundClip' => 'border-box',
						),
					),
				),
			),
			array(
				'@mobile' => array(
					':hover' => array(
						'background' => array( 'backgroundClip' => 'border-box' ),
					),
				),
			),
			'<div class="wp-block-button"><a class="wp-block-button__link">Click me</a></div>'
		);

		$this->assertStringContainsString( 'background-clip:border-box !important;', $actual_stylesheet );
		$this->assertStringNotContainsString( 'background-image:unset', $actual_stylesheet );
	}

	/**
	 * Tests that a responsive pseudo-state escapes a text clip set by the
	 * default pseudo-state.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_pseudo_state_escapes_the_default_pseudo_state_text_clip() {
		$block_type = $this->ensure_block_registered(
			'core/button',
			array( 'root' => '.wp-block-button .wp-block-button__link' ),
			array( 'background' => array( 'backgroundClip' => true ) )
		);
		$supports   = $block_type->supports;

		$block_type->supports['background']['backgroundClip'] = true;

		try {
			$block = array(
				'blockName' => 'core/button',
				'attrs'     => array(
					'style' => array(
						':hover'  => array(
							'background' => array(
								'gradient'       => 'linear-gradient(135deg,#ff0000,#0000ff)',
								'backgroundClip' => 'text',
							),
						),
						'@mobile' => array(
							':hover' => array(
								'background' => array( 'backgroundClip' => 'border-box' ),
							),
						),
					),
				),
			);

			$actual = gutenberg_render_block_states_support( '<div class="wp-block-button"><a class="wp-block-button__link">Click me</a></div>', $block );
		} finally {
			$block_type->supports = $supports;
		}

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . ' .wp-block-button__link:hover{background-clip:border-box !important;-webkit-text-fill-color:currentColor !important;background-image:unset !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that background-image reset is not added when the state also sets a legacy gradient.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_background_resets
	 */
	public function test_no_background_image_reset_when_state_sets_legacy_gradient() {
		$actual = gutenberg_get_state_declarations_with_background_resets(
			array(
				'background-color' => '#ff0000 !important',
				'background'       => 'linear-gradient(135deg, #ff0000, #0000ff) !important',
			)
		);

		$this->assertSame(
			array(
				'background-color' => '#ff0000 !important',
				'background'       => 'linear-gradient(135deg, #ff0000, #0000ff) !important',
			),
			$actual
		);
	}

	/**
	 * Tests that background-image reset is not added when the state also sets a modern gradient.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_background_resets
	 */
	public function test_no_background_image_reset_when_state_sets_modern_gradient() {
		$actual = gutenberg_get_state_declarations_with_background_resets(
			array(
				'background-color' => '#ff0000 !important',
				'background-image' => 'linear-gradient(135deg, #ff0000, #0000ff) !important',
			)
		);

		$this->assertSame(
			array(
				'background-color' => '#ff0000 !important',
				'background-image' => 'linear-gradient(135deg, #ff0000, #0000ff) !important',
			),
			$actual
		);
	}

	/**
	 * Tests that declarations without background-color are returned unchanged.
	 *
	 * @covers ::gutenberg_get_state_declarations_with_background_resets
	 */
	public function test_no_background_reset_when_no_background_color() {
		$input  = array(
			'color' => '#ff0000 !important',
		);
		$actual = gutenberg_get_state_declarations_with_background_resets( $input );

		$this->assertSame( $input, $actual );
	}

	/**
	 * Tests that fallback dimension styles are added for aspect ratio.
	 *
	 * @covers ::gutenberg_get_state_style_with_fallback_dimension_styles
	 */
	public function test_adds_fallback_dimension_styles_for_aspect_ratio() {
		$actual = gutenberg_get_state_style_with_fallback_dimension_styles(
			array(
				'dimensions' => array(
					'aspectRatio' => '16/9',
				),
			)
		);

		$this->assertSame(
			array(
				'dimensions' => array(
					'aspectRatio' => '16/9',
					'minHeight'   => 'unset',
					'height'      => 'unset',
				),
			),
			$actual
		);
	}

	/**
	 * Tests that fallback dimension styles are not added for the default aspect ratio.
	 *
	 * @covers ::gutenberg_get_state_style_with_fallback_dimension_styles
	 */
	public function test_does_not_add_fallback_dimension_styles_for_default_aspect_ratio() {
		$actual = gutenberg_get_state_style_with_fallback_dimension_styles(
			array(
				'dimensions' => array(
					'aspectRatio' => 'auto',
				),
			)
		);

		$this->assertSame(
			array(
				'dimensions' => array(
					'aspectRatio' => 'auto',
				),
			),
			$actual
		);
	}

	/**
	 * Tests that fallback aspectRatio styles are added for height.
	 *
	 * @covers ::gutenberg_get_state_style_with_fallback_dimension_styles
	 */
	public function test_adds_fallback_aspect_ratio_style_for_height() {
		$actual = gutenberg_get_state_style_with_fallback_dimension_styles(
			array(
				'dimensions' => array(
					'height' => '20rem',
				),
			)
		);

		$this->assertSame(
			array(
				'dimensions' => array(
					'height'      => '20rem',
					'aspectRatio' => 'unset',
				),
			),
			$actual
		);
	}

	/**
	 * Tests that modifier classes on the first compound selector are preserved
	 * when state selectors are scoped to the block wrapper.
	 *
	 * @covers ::gutenberg_build_state_selector
	 */
	public function test_build_state_selector_preserves_first_compound_modifier_classes() {
		$actual = gutenberg_build_state_selector(
			'.wp-states-test',
			'.wp-block-search.wp-block-search__button-outside .wp-block-search__input',
			':hover'
		);

		$this->assertSame(
			'.wp-states-test.wp-block-search__button-outside .wp-block-search__input:hover',
			$actual
		);
	}

	/**
	 * Tests that child combinators without surrounding spaces are preserved when
	 * state selectors are scoped to the block wrapper.
	 *
	 * @covers ::gutenberg_build_state_selector
	 */
	public function test_build_state_selector_preserves_child_combinator_without_spaces() {
		$actual = gutenberg_build_state_selector(
			'.wp-states-test',
			'.wp-block-foo>.inner',
			':hover'
		);

		$this->assertSame(
			'.wp-states-test>.inner:hover',
			$actual
		);
	}

	/**
	 * Tests that selector lists are split without splitting selector-function arguments.
	 *
	 * @covers ::gutenberg_build_state_selector
	 */
	public function test_build_state_selector_splits_selector_lists_without_splitting_selector_function_arguments() {
		$actual = gutenberg_build_state_selector(
			'.wp-states-test',
			'.wp-block-example:not(.foo, .bar) .inner, .wp-block-example .fallback',
			':hover'
		);

		$this->assertSame(
			'.wp-states-test:not(.foo, .bar) .inner:hover, .wp-states-test .fallback:hover',
			$actual
		);
	}

	/**
	 * Tests that a leading compound naming a different block is kept as an
	 * ancestor, and the instance class goes on the block's own compound.
	 *
	 * @covers ::gutenberg_build_state_selector
	 * @covers ::gutenberg_get_state_selector_ancestor
	 *
	 * @dataProvider data_build_state_selector_with_block_name
	 *
	 * @param string $block_name     Block name.
	 * @param string $block_selector Block or feature selector.
	 * @param string $expected       Expected scoped selector.
	 */
	public function test_build_state_selector_with_block_name( $block_name, $block_selector, $expected ) {
		$this->assertSame(
			$expected,
			gutenberg_build_state_selector( '.wp-states-test', $block_selector, ':hover', $block_name )
		);
	}

	/**
	 * Tests that the selectors registered by core blocks scope to their own element.
	 *
	 * The cases above pass selectors as literals, so a change to a block's
	 * `block.json` would not reach them. This one reads what the block actually
	 * registers, and fails if a selector changes into a shape the scoping does
	 * not handle.
	 *
	 * @covers ::gutenberg_build_state_selector
	 * @covers ::gutenberg_get_state_selector_ancestor
	 *
	 * @dataProvider data_registered_block_selectors_scope_to_their_own_element
	 *
	 * @param string $block_name Block name.
	 * @param string $feature    Key in the block's `selectors` metadata.
	 */
	public function test_registered_block_selectors_scope_to_their_own_element( $block_name, $feature ) {
		$block_type = WP_Block_Type_Registry::get_instance()->get_registered( $block_name );

		if ( ! $block_type || empty( $block_type->selectors[ $feature ] ) ) {
			$this->markTestSkipped( "$block_name does not register a '$feature' selector." );
		}

		$scoped = gutenberg_build_state_selector(
			'.wp-states-test',
			$block_type->selectors[ $feature ],
			':hover',
			$block_name
		);

		/*
		 * The instance class sits on the block's own element, so the state
		 * selector has to end on that class rather than describe a descendant
		 * of it.
		 */
		$this->assertStringEndsWith(
			'.wp-states-test:hover',
			$scoped,
			"The scoped '$feature' selector for $block_name does not land on the block's own element."
		);
	}

	/**
	 * Data provider for test_registered_block_selectors_scope_to_their_own_element().
	 *
	 * @return array<string, array<string, string>>
	 */
	public function data_registered_block_selectors_scope_to_their_own_element() {
		// Only selectors that target the block's own element belong here. A
		// feature selector for a descendant, such as a link inside the block,
		// ends on that descendant by design.
		return array(
			'list item root'   => array(
				'block_name' => 'core/list-item',
				'feature'    => 'root',
			),
			'list item border' => array(
				'block_name' => 'core/list-item',
				'feature'    => 'border',
			),
		);
	}

	/**
	 * Data provider for test_build_state_selector_with_block_name().
	 *
	 * @return array<string, array<string, string>>
	 */
	public function data_build_state_selector_with_block_name(): array {
		return array(
			'own class'                              => array(
				'block_name'     => 'core/paragraph',
				'block_selector' => '.wp-block-paragraph',
				'expected'       => '.wp-states-test:hover',
			),
			'tag name'                               => array(
				'block_name'     => 'core/paragraph',
				'block_selector' => 'p',
				'expected'       => '.wp-states-test:hover',
			),
			'own class with modifier'                => array(
				'block_name'     => 'core/x',
				'block_selector' => '.wp-block-x.is-style-y',
				'expected'       => '.wp-states-test.is-style-y:hover',
			),
			'own class with descendant'              => array(
				'block_name'     => 'core/search',
				'block_selector' => '.wp-block-search .wp-block-search__input',
				'expected'       => '.wp-states-test .wp-block-search__input:hover',
			),
			'ancestor block with child combinator'   => array(
				'block_name'     => 'core/list-item',
				'block_selector' => '.wp-block-list > li',
				'expected'       => '.wp-block-list > .wp-states-test:hover',
			),
			'ancestor block with :not()'             => array(
				'block_name'     => 'core/list-item',
				'block_selector' => '.wp-block-list:not(.wp-block-list .wp-block-list) > li',
				'expected'       => '.wp-block-list:not(.wp-block-list .wp-block-list) > .wp-states-test:hover',
			),
			'ancestor block with element descendant' => array(
				'block_name'     => 'core/list-item',
				'block_selector' => '.wp-block-list > li a',
				'expected'       => '.wp-block-list > .wp-states-test a:hover',
			),
			'other block with nested block element'  => array(
				'block_name'     => 'test/state-button',
				'block_selector' => '.wp-block-button .wp-block-button__link',
				'expected'       => '.wp-states-test .wp-block-button__link:hover',
			),
			'selector list'                          => array(
				'block_name'     => 'core/list-item',
				'block_selector' => '.wp-block-list > li, .wp-block-list-item .inner',
				'expected'       => '.wp-block-list > .wp-states-test:hover, .wp-states-test .inner:hover',
			),
		);
	}

	/**
	 * Tests that a List Item responsive value is scoped to the `li` itself.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_state_scopes_ancestor_root_selector_to_block_wrapper() {
		$this->ensure_block_registered(
			'core/list-item',
			array( 'root' => '.wp-block-list > li' )
		);

		$block = array(
			'blockName' => 'core/list-item',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'background' => '#ff00d0',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( '<li>Item</li>', $block );

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.wp-block-list > .' . $matches[0] . '{background-color:#ff00d0 !important;background-image:unset !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that preset values are converted to CSS custom property references.
	 *
	 * @covers ::gutenberg_normalize_state_preset_vars
	 */
	public function test_converts_state_preset_vars_to_css_vars() {
		$actual = gutenberg_normalize_state_preset_vars(
			array(
				'border'     => array(
					'color' => 'var:preset|color|accent-1',
				),
				'typography' => array(
					'fontSize'   => 'var:preset|font-size|3xl',
					'fontFamily' => 'var:preset|font-family|heavenlyBlue',
				),
			)
		);

		$this->assertSame(
			array(
				'border'     => array(
					'color' => 'var(--wp--preset--color--accent-1)',
				),
				'typography' => array(
					'fontSize'   => 'var(--wp--preset--font-size--3-xl)',
					'fontFamily' => 'var(--wp--preset--font-family--heavenly-blue)',
				),
			),
			$actual
		);
	}

	/**
	 * Tests that block content is returned unchanged when the block name is missing.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_returns_unchanged_when_block_name_missing() {
		$block_content = '<div class="wp-block-test">Hello</div>';
		$block         = array(
			'blockName' => '',
			'attrs'     => array(),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Tests that block content is returned unchanged when content is empty.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_returns_unchanged_when_block_content_empty() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array(
				'style' => array(
					':hover' => array( 'color' => array( 'text' => '#ff0000' ) ),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( '', $block );

		$this->assertSame( '', $actual );
	}

	/**
	 * Tests that block content is returned unchanged when the block has no configured pseudo-states.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_returns_unchanged_when_block_has_no_configured_pseudo_states() {
		$this->test_block_name = 'test/no-pseudo-state-config';
		register_block_type(
			$this->test_block_name,
			array(
				'api_version' => 3,
				'attributes'  => array(
					'style' => array( 'type' => 'object' ),
				),
				'supports'    => array(),
			)
		);

		$block_content = '<div class="wp-block-test">Hello</div>';
		$block         = array(
			'blockName' => 'test/no-pseudo-state-config',
			'attrs'     => array(
				'style' => array(
					':hover' => array( 'color' => array( 'text' => '#ff0000' ) ),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Tests that block content is returned unchanged when no pseudo-state styles are set.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_returns_unchanged_when_no_state_styles_set() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array(
				'style' => array(
					'color' => array( 'text' => '#000000' ),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Tests that block content is returned unchanged when the pseudo-state key is an empty array.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_returns_unchanged_when_state_style_is_empty_array() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array(
				'style' => array(
					':hover' => array(),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Tests that hover text color generates scoped CSS with !important.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_text_color_generates_scoped_css() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array( ':hover' => array( 'color' => array( 'text' => '#e6ffe8' ) ) );
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that hover background color generates scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_background_color_generates_scoped_css() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array( ':hover' => array( 'color' => array( 'background' => '#ff00d0' ) ) );
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that hover text and background color both appear in a single rule.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_text_and_background_color_in_same_rule() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'color' => array(
					'background' => '#ff00d0',
					'text'       => '#e6ffe8',
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that a font family stored as a preset reference is resolved to a CSS
	 * custom property in the generated style tag.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_font_family_preset_reference_generates_css_custom_property() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'typography' => array( 'fontFamily' => 'var:preset|font-family|heading' ),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that hover font size generates scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_font_size_generates_scoped_css() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'typography' => array( 'fontSize' => '1.5rem' ),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that hover border width and color generate a scoped style tag.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_border_width_and_color_generate_scoped_css() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'width' => '2px',
					'color' => '#000000',
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );
		$this->assertStringContainsString(
			'border-width:2px !important;',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'border-style:solid;',
			$actual_stylesheet
		);
		$this->assertStringNotContainsString(
			'border-style:solid !important;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that explicitly-authored hover border style declarations use !important.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_authored_border_style_generates_important_css_declaration() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'style' => 'solid',
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		gutenberg_render_block_states_support( $block_content, $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'border-style:solid !important;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that explicitly-authored side border style declarations use !important.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_authored_side_border_style_generates_important_css_declaration() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'top' => array(
						'style' => 'dashed',
					),
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		gutenberg_render_block_states_support( $block_content, $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'border-top-style:dashed !important;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that hover side border color declarations use !important.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_side_border_color_generates_important_css_declaration() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'top' => array(
						'color' => '#0000ff',
					),
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		gutenberg_render_block_states_support( $block_content, $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'border-top-color:#0000ff !important;',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'border-top-style:solid;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a preset hover border color is emitted as a CSS declaration.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_preset_border_color_generates_css_declaration() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'color' => 'var:preset|color|accent-1',
				),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts = $this->build_expected_state_output( $state_styles );
		gutenberg_render_block_states_support( $block_content, $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'.' . $parts['unique_class'] . ':hover{',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'border-color:var(--wp--preset--color--accent-1) !important;',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'border-style:solid;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that hover border radius generates scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_hover_border_radius_generates_scoped_css() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array( 'radius' => '8px' ),
			),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that multiple states each generate a separate scoped CSS rule.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_multiple_states_generate_separate_css_rules() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array(
			':hover'         => array( 'color' => array( 'text' => '#ff0000' ) ),
			':focus'         => array( 'color' => array( 'text' => '#00ff00' ) ),
			':focus-visible' => array( 'color' => array( 'text' => '#0000ff' ) ),
		);
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that unconfigured pseudo-state keys are ignored.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_unconfigured_pseudo_state_is_ignored() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array(
				'style' => array(
					':visited' => array( 'color' => array( 'text' => '#ff0000' ) ),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $block_content, $actual );
	}

	/**
	 * Tests that a responsive root state generates media-query scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_root_state_generates_media_query_scoped_css() {
		$this->ensure_block_registered( 'core/paragraph' );

		$block_content = '<p class="wp-block-paragraph">Hello</p>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'text' => '#ff0000',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<p class="wp-block-paragraph (wp-states-[a-f0-9]{8})">Hello<\/p>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . '{color:#ff0000 !important;-webkit-text-fill-color:currentColor !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a responsive text color fills the letters again for a block
	 * that supports the background clip, so a text gradient from global styles
	 * cannot hide it.
	 *
	 */
	public function test_responsive_text_color_fills_text_for_a_block_that_supports_the_clip() {
		$this->ensure_block_registered(
			'test/responsive-text-clip-state',
			array(),
			array( 'background' => array( 'backgroundClip' => true ) )
		);

		$block = array(
			'blockName' => 'test/responsive-text-clip-state',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'text' => '#ff0000',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( '<div class="wp-block-test">Hello</div>', $block );
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . '{color:#ff0000 !important;-webkit-text-fill-color:currentColor !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that responsive text alignment generates media-query scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_text_alignment_generates_media_query_scoped_css() {
		$this->ensure_block_registered( 'core/paragraph' );

		$block_content = '<p class="wp-block-paragraph has-text-align-left">Hello</p>';
		$block         = array(
			'blockName' => 'core/paragraph',
			'attrs'     => array(
				'style' => array(
					'typography' => array(
						'textAlign' => 'left',
					),
					'@mobile'    => array(
						'typography' => array(
							'textAlign' => 'right',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<p class="wp-block-paragraph has-text-align-left (wp-states-[a-f0-9]{8})">Hello<\/p>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . '{text-align:right !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a responsive element color generates media-query scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_element_color_generates_media_query_scoped_css() {
		$this->ensure_block_registered( 'core/group' );

		$block_content = '<div class="wp-block-group"><p><a href="#">Link</a></p></div>';
		$block         = array(
			'blockName' => 'core/group',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'elements' => array(
							'link' => array(
								'color' => array(
									'text' => '#00ff00',
								),
							),
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<div class="wp-block-group (wp-states-[a-f0-9]{8})"><p><a href="#">Link<\/a><\/p><\/div>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . ' a:where(:not(.wp-element-button)){color:#00ff00 !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a responsive element transform is not output, as transforms
	 * are for blocks only.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_element_transform_is_not_output() {
		$this->ensure_block_registered( 'core/group' );

		$block_content = '<div class="wp-block-group"><p><a href="#">Link</a></p></div>';
		$block         = array(
			'blockName' => 'core/group',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'elements' => array(
							'link' => array(
								'color'     => array(
									'text' => '#00ff00',
								),
								'transform' => array(
									'rotate' => '10deg',
								),
								':hover'    => array(
									'transform' => array(
										'rotate'    => '20deg',
										'translate' => array( 'x' => '10px' ),
										'scale'     => 2,
									),
								),
							),
						),
					),
				),
			),
		);

		gutenberg_render_block_states_support( $block_content, $block );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString( 'color:#00ff00 !important;', $actual_stylesheet );
		$this->assertStringNotContainsString( 'rotate', $actual_stylesheet );
		$this->assertStringNotContainsString( 'translate', $actual_stylesheet );
		$this->assertStringNotContainsString( 'scale', $actual_stylesheet );
	}

	/**
	 * Tests that a responsive pseudo-state generates media-query scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_pseudo_state_generates_media_query_scoped_css() {
		$this->ensure_block_registered(
			'core/button',
			array( 'root' => '.wp-block-button .wp-block-button__link' )
		);

		$block_content = '<div class="wp-block-button"><a class="wp-block-button__link">Click me</a></div>';
		$block         = array(
			'blockName' => 'core/button',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						':hover' => array(
							'color' => array(
								'background' => '#ff00d0',
							),
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<div class="wp-block-button (wp-states-[a-f0-9]{8})"><a class="wp-block-button__link">Click me<\/a><\/div>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $matches[0] . ' .wp-block-button__link:hover{background-color:#ff00d0 !important;background-image:unset !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a responsive background gradient generates media-query scoped CSS.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_background_gradient_generates_media_query_scoped_css() {
		$this->ensure_block_registered( 'core/group' );

		$block_content = '<div class="wp-block-group">Hello</div>';
		$block         = array(
			'blockName' => 'core/group',
			'attrs'     => array(
				'style' => array(
					'@tablet' => array(
						'background' => array(
							'gradient' => 'linear-gradient(135deg,rgb(119,255,112) 0%,rgb(253,254,215) 99%)',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<div class="wp-block-group (wp-states-[a-f0-9]{8})">Hello<\/div>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (480px < width <= 782px){.' . $matches[0] . '{background-image:linear-gradient(135deg,rgb(119,255,112) 0%,rgb(253,254,215) 99%) !important;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that responsive styles are routed through block feature selectors.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_state_routes_feature_selectors() {
		$this->ensure_block_registered(
			'core/button',
			array(
				'root'       => '.wp-block-button .wp-block-button__link',
				'dimensions' => array(
					'root'  => '.wp-block-button',
					'width' => '.wp-block-button',
				),
			)
		);

		$block_content = '<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Click</a></div>';
		$block         = array(
			'blockName' => 'core/button',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color'      => array(
							'background' => '#ff00d0',
						),
						'dimensions' => array(
							'width' => '50%',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertMatchesRegularExpression(
			'/^<div class="wp-block-button (wp-states-[a-f0-9]{8})"><a class="wp-block-button__link wp-element-button">Click<\/a><\/div>$/',
			$actual
		);
		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'.' . $matches[0] . ' .wp-block-button__link{background-color:#ff00d0 !important;background-image:unset !important;}',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'.' . $matches[0] . '{width:50% !important;}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that state styles use a block's legacy `__experimentalSelector`.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_state_routes_legacy_experimental_selector() {
		$this->ensure_block_registered(
			'test/legacy-selector',
			array(),
			array(
				'color' => array(
					'background'                      => true,
					'__experimentalSelector'          => 'table, th',
					'__experimentalSkipSerialization' => array( 'text', 'background' ),
				),
			)
		);

		$block_content = '<div class="wp-block-legacy-selector"><table><th>Head</th></table></div>';
		$block         = array(
			'blockName' => 'test/legacy-selector',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'background' => '#00ff00',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, 'A state class should be added to the block wrapper.' );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'.' . $matches[0] . ' table, .' . $matches[0] . ' th{background-color:#00ff00 !important;',
			$actual_stylesheet
		);
		$this->assertStringNotContainsString(
			'.' . $matches[0] . '{background-color:#00ff00',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a block declaring the selectors API ignores legacy selectors.
	 *
	 * `wp_get_block_css_selector()` only consults `__experimentalSelector` when a
	 * block declares no `selectors` map, and state styles follow the same rule.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_state_ignores_legacy_selector_when_selectors_declared() {
		$this->ensure_block_registered(
			'test/modern-and-legacy-selector',
			array(
				'root'  => '.wp-block-test-modern-and-legacy-selector',
				'color' => array(
					'root' => '.wp-block-test-modern-and-legacy-selector',
					'text' => '.wp-block-test-modern-and-legacy-selector .text',
				),
			),
			array(
				'color' => array(
					'text'                   => true,
					'__experimentalSelector' => 'table, th',
				),
			)
		);

		$block_content = '<div class="wp-block-test-modern-and-legacy-selector"><table><th>Head</th></table></div>';
		$block         = array(
			'blockName' => 'test/modern-and-legacy-selector',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'text' => '#00ff00',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, 'A state class should be added to the block wrapper.' );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'.' . $matches[0] . ' .text{color:#00ff00 !important;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a legacy root selector naming an outer block still scopes to the block itself.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_responsive_state_ignores_legacy_root_selector() {
		$this->ensure_block_registered(
			'test/legacy-outer-root',
			array(),
			array(
				'__experimentalSelector' => '.wp-block-test-outer .wp-block-test-legacy-outer-root',
				'color'                  => array(
					'background' => true,
				),
			)
		);

		$block_content = '<div class="wp-block-test-legacy-outer-root">Content</div>';
		$block         = array(
			'blockName' => 'test/legacy-outer-root',
			'attrs'     => array(
				'style' => array(
					'@mobile' => array(
						'color' => array(
							'background' => '#00ff00',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_block_states_support( $block_content, $block );

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, 'A state class should be added to the block wrapper.' );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'.' . $matches[0] . '{background-color:#00ff00 !important;',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a rotation in a state outputs the individual `rotate` property
	 * under the block's transform feature selector, or its root selector.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 *
	 * @dataProvider data_rotation_states
	 *
	 * @param string $block_name    Block name.
	 * @param string $block_content Rendered block content.
	 * @param array  $style         Block style attribute.
	 * @param string $expected_css  Expected CSS, with `%s` for the state class.
	 */
	public function test_rotation_state_generates_rotate_css( $block_name, $block_content, $style, $expected_css ) {
		$actual = gutenberg_render_block_states_support(
			$block_content,
			array(
				'blockName' => $block_name,
				'attrs'     => array( 'style' => $style ),
			)
		);

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertSame( sprintf( $expected_css, $matches[0] ?? '' ), $actual_stylesheet );
		$this->assertStringNotContainsString( 'transform', $actual_stylesheet );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_rotation_states() {
		$button = '<div class="wp-block-button"><a class="wp-block-button__link">Click</a></div>';

		return array(
			'hover'          => array(
				'core/button',
				$button,
				array( ':hover' => array( 'transform' => array( 'rotate' => '10deg' ) ) ),
				'.%s .wp-block-button__link:hover{rotate:10deg !important;}',
			),
			'hover viewport' => array(
				'core/button',
				$button,
				array( '@mobile' => array( ':hover' => array( 'transform' => array( 'rotate' => '-10deg' ) ) ) ),
				'@media (width <= 480px){.%s .wp-block-button__link:hover{rotate:-10deg !important;}}',
			),
			'viewport'       => array(
				'core/group',
				'<div class="wp-block-group"><p>Text</p></div>',
				array( '@mobile' => array( 'transform' => array( 'rotate' => '0' ) ) ),
				'@media (width <= 480px){.%s{rotate:0 !important;}}',
			),
		);
	}

	/**
	 * Tests that an offset in a state outputs a custom property for each axis it
	 * sets and the `translate` property, combined with a rotation, under the
	 * block's transform feature selector or its root selector.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 *
	 * @dataProvider data_translation_states
	 *
	 * @param string $block_name    Block name.
	 * @param string $block_content Rendered block content.
	 * @param array  $style         Block style attribute.
	 * @param string $expected_css  Expected CSS, with `%s` for the state class.
	 */
	public function test_translation_state_generates_translate_css( $block_name, $block_content, $style, $expected_css ) {
		$actual = gutenberg_render_block_states_support(
			$block_content,
			array(
				'blockName' => $block_name,
				'attrs'     => array( 'style' => $style ),
			)
		);

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertSame( sprintf( $expected_css, $matches[0] ?? '' ), $actual_stylesheet );
		$this->assertStringNotContainsString( 'transform', $actual_stylesheet );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_translation_states() {
		$button = '<div class="wp-block-button"><a class="wp-block-button__link">Click</a></div>';

		return array(
			'hover'          => array(
				'core/button',
				$button,
				array( ':hover' => array( 'transform' => array( 'translate' => array( 'y' => '-4px' ) ) ) ),
				'.%s .wp-block-button__link:hover{--wp--style--translate-y:-4px !important;translate:var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important;}',
			),
			'hover viewport' => array(
				'core/button',
				$button,
				array(
					'@mobile' => array(
						':hover' => array(
							'transform' => array(
								'rotate'    => '2deg',
								'translate' => array( 'x' => '1rem' ),
							),
						),
					),
				),
				'@media (width <= 480px){.%s .wp-block-button__link:hover{rotate:2deg !important;--wp--style--translate-x:1rem !important;translate:var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important;}}',
			),
			'viewport'       => array(
				'core/group',
				'<div class="wp-block-group"><p>Text</p></div>',
				array(
					'@mobile' => array(
						'transform' => array(
							'translate' => array(
								'x' => '0',
								'y' => '10%',
							),
						),
					),
				),
				'@media (width <= 480px){.%s{--wp--style--translate-x:0 !important;--wp--style--translate-y:10%% !important;translate:var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important;}}',
			),
		);
	}

	/**
	 * Tests that a viewport offset sets only its own axis, so the other axis
	 * still comes from the block's default offset or Global Styles.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 *
	 * @dataProvider data_translation_state_sets_only_its_axis
	 *
	 * @param array  $style        Block style attribute.
	 * @param string $expected_css Expected CSS, with `%s` for the state class.
	 */
	public function test_translation_state_sets_only_its_axis( $style, $expected_css ) {
		$filter = static function ( $theme_json ) {
			return $theme_json->update_with(
				array(
					'version' => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
					'styles'  => array(
						'blocks' => array(
							'core/group' => array(
								'transform' => array( 'translate' => array( 'x' => '3rem' ) ),
							),
						),
					),
				)
			);
		};
		add_filter( 'wp_theme_json_data_theme', $filter );
		WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();

		try {
			$actual = gutenberg_render_block_states_support(
				'<div class="wp-block-group"><p>Text</p></div>',
				array(
					'blockName' => 'core/group',
					'attrs'     => array( 'style' => $style ),
				)
			);
		} finally {
			remove_filter( 'wp_theme_json_data_theme', $filter );
			WP_Theme_JSON_Resolver_Gutenberg::clean_cached_data();
		}

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$this->assertSame(
			sprintf( $expected_css, $matches[0] ?? '' ),
			gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) )
		);
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_translation_state_sets_only_its_axis() {
		return array(
			'over the block default' => array(
				array(
					'transform' => array( 'translate' => array( 'x' => '1px' ) ),
					'@mobile'   => array( 'transform' => array( 'translate' => array( 'y' => '1rem' ) ) ),
				),
				'@media (width <= 480px){.%s{--wp--style--translate-y:1rem !important;translate:var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important;}}',
			),
			'over Global Styles'     => array(
				array( '@mobile' => array( 'transform' => array( 'translate' => array( 'y' => '1rem' ) ) ) ),
				'@media (width <= 480px){.%s{--wp--style--translate-y:1rem !important;translate:var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important;}}',
			),
		);
	}

	/**
	 * Tests that a scale in a state outputs the individual `scale` property,
	 * never for an element.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 *
	 * @dataProvider data_scale_states
	 *
	 * @param string $block_name    Block name.
	 * @param string $block_content Rendered block content.
	 * @param array  $style         Block style attribute.
	 * @param string $expected_css  Expected CSS, with `%s` for the state class.
	 */
	public function test_scale_state_generates_scale_css( $block_name, $block_content, $style, $expected_css ) {
		$this->ensure_block_registered( $block_name );

		$actual = gutenberg_render_block_states_support(
			$block_content,
			array(
				'blockName' => $block_name,
				'attrs'     => array( 'style' => $style ),
			)
		);

		preg_match( '/wp-states-[a-f0-9]{8}/', $actual, $matches );
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertSame( sprintf( $expected_css, $matches[0] ?? '' ), $actual_stylesheet );
		$this->assertStringNotContainsString( 'transform', $actual_stylesheet );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_scale_states() {
		$group = '<div class="wp-block-group"><p><a href="#">Link</a></p></div>';

		return array(
			'viewport'                     => array(
				'core/group',
				$group,
				array(
					'@mobile' => array(
						'transform' => array(
							'rotate' => '5deg',
							'scale'  => 1.2,
						),
					),
				),
				'@media (width <= 480px){.%s{rotate:5deg !important;scale:1.2 !important;}}',
			),
			'viewport zero'                => array(
				'core/group',
				$group,
				array( '@mobile' => array( 'transform' => array( 'scale' => 0 ) ) ),
				'@media (width <= 480px){.%s{scale:0 !important;}}',
			),
			'viewport invalid'             => array(
				'core/group',
				$group,
				array( '@mobile' => array( 'transform' => array( 'scale' => 'var(--x)' ) ) ),
				'',
			),
			'viewport element'             => array(
				'core/group',
				$group,
				array( '@mobile' => array( 'elements' => array( 'link' => array( 'transform' => array( 'scale' => 2 ) ) ) ) ),
				'',
			),
			'viewport element hover state' => array(
				'core/group',
				$group,
				array( '@mobile' => array( 'elements' => array( 'link' => array( ':hover' => array( 'transform' => array( 'scale' => 2 ) ) ) ) ) ),
				'',
			),
		);
	}

	/**
	 * Tests that a responsive block gap state generates layout spacing CSS.
	 *
	 * Responsive layout CSS is owned by gutenberg_render_layout_support_flag()
	 * so it shares a selector with the base layout (the inner block wrapper for
	 * wrapper blocks) instead of being scoped to a separate `wp-states-…` class.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_block_gap_state_generates_layout_spacing_css() {
		$this->ensure_block_registered(
			'test/responsive-flow-layout-state',
			array(),
			array(
				'layout'  => array(
					'default' => array(
						'type' => 'default',
					),
				),
				'spacing' => array(
					'blockGap' => true,
				),
			)
		);

		add_theme_support( 'appearance-tools' );
		WP_Theme_JSON_Resolver::clean_cached_data();

		try {
			$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
			$block         = array(
				'blockName'    => 'test/responsive-flow-layout-state',
				'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
				'attrs'        => array(
					'layout' => array(
						'type' => 'default',
					),
					'style'  => array(
						'@mobile' => array(
							'spacing' => array(
								'blockGap' => '12px',
							),
						),
					),
				),
			);

			$actual = gutenberg_render_layout_support_flag( $block_content, $block );
			preg_match( '/wp-container-test-responsive-flow-layout-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
			$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
			$container_class   = $matches[0];
			$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

			$this->assertStringContainsString(
				'@media (width <= 480px){.' . $container_class . ' > *{margin-block-start:0;margin-block-end:0;}}',
				$actual_stylesheet
			);
			$this->assertStringContainsString(
				'@media (width <= 480px){.' . $container_class . ' > * + *{margin-block-start:12px;margin-block-end:0;}}',
				$actual_stylesheet
			);
		} finally {
			remove_theme_support( 'appearance-tools' );
			WP_Theme_JSON_Resolver::clean_cached_data();
		}
	}

	/**
	 * Tests that responsive block gap state CSS uses the block's active layout type.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_block_gap_state_uses_active_layout_type() {
		$this->ensure_block_registered(
			'test/responsive-flex-layout-state',
			array(),
			array(
				'layout'  => array(
					'default' => array(
						'type' => 'flex',
					),
				),
				'spacing' => array(
					'blockGap' => true,
				),
			)
		);

		add_theme_support( 'appearance-tools' );
		WP_Theme_JSON_Resolver::clean_cached_data();

		try {
			$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
			$block         = array(
				'blockName'    => 'test/responsive-flex-layout-state',
				'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
				'attrs'        => array(
					'layout' => array(
						'type' => 'flex',
					),
					'style'  => array(
						'@mobile' => array(
							'spacing' => array(
								'blockGap' => '12px',
							),
						),
					),
				),
			);

			$actual = gutenberg_render_layout_support_flag( $block_content, $block );
			preg_match( '/wp-container-test-responsive-flex-layout-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
			$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
			$container_class   = $matches[0];
			$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

			$this->assertStringContainsString(
				'@media (width <= 480px){.' . $container_class . '{gap:12px;}}',
				$actual_stylesheet
			);
		} finally {
			remove_theme_support( 'appearance-tools' );
			WP_Theme_JSON_Resolver::clean_cached_data();
		}
	}

	/**
	 * Tests that responsive layout state CSS can override grid layout values.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_layout_state_generates_grid_layout_css() {
		$this->ensure_block_registered(
			'test/responsive-grid-layout-state',
			array(),
			array(
				'layout' => array(
					'default' => array(
						'type' => 'grid',
					),
				),
			)
		);

		$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
		$block         = array(
			'blockName'    => 'test/responsive-grid-layout-state',
			'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
			'attrs'        => array(
				'layout' => array(
					'type' => 'grid',
				),
				'style'  => array(
					'@mobile' => array(
						'layout' => array(
							'minimumColumnWidth' => '8rem',
						),
					),
				),
			),
		);

		$actual = gutenberg_render_layout_support_flag( $block_content, $block );
		preg_match( '/wp-container-test-responsive-grid-layout-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
		$container_class   = $matches[0];
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $container_class . '{grid-template-columns:repeat(auto-fill, minmax(min(8rem, 100%), 1fr));}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that responsive layout state CSS can override grid columns.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_layout_state_generates_grid_column_count_css() {
		$this->ensure_block_registered(
			'test/responsive-grid-column-layout-state',
			array(),
			array(
				'layout' => array(
					'default' => array(
						'type' => 'grid',
					),
				),
			)
		);

		$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
		$block         = array(
			'blockName'    => 'test/responsive-grid-column-layout-state',
			'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
			'attrs'        => array(
				'layout' => array(
					'type' => 'grid',
				),
				'style'  => array(
					'@mobile' => array(
						'layout' => array(
							'columnCount' => 3,
						),
					),
				),
			),
		);

		$actual = gutenberg_render_layout_support_flag( $block_content, $block );
		preg_match( '/wp-container-test-responsive-grid-column-layout-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
		$container_class   = $matches[0];
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $container_class . '{grid-template-columns:repeat(3, minmax(0, 1fr));}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that different responsive layout states generate different container
	 * classes, even when the base layout configuration is identical.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_layout_state_generates_distinct_container_classes_for_distinct_viewport_styles() {
		$this->ensure_block_registered(
			'test/responsive-grid-distinct-layout-state',
			array(),
			array(
				'layout' => array(
					'default' => array(
						'type' => 'grid',
					),
				),
			)
		);

		$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
		$base_block    = array(
			'blockName'    => 'test/responsive-grid-distinct-layout-state',
			'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
			'attrs'        => array(
				'layout' => array(
					'type' => 'grid',
				),
			),
		);
		$first_block   = array_replace_recursive(
			$base_block,
			array(
				'attrs' => array(
					'style' => array(
						'@mobile' => array(
							'layout' => array(
								'columnCount' => 3,
							),
						),
					),
				),
			)
		);
		$second_block  = array_replace_recursive(
			$base_block,
			array(
				'attrs' => array(
					'style' => array(
						'@mobile' => array(
							'layout' => array(
								'columnCount' => 4,
							),
						),
					),
				),
			)
		);

		$first_actual  = gutenberg_render_layout_support_flag( $block_content, $first_block );
		$second_actual = gutenberg_render_layout_support_flag( $block_content, $second_block );

		preg_match( '/wp-container-test-responsive-grid-distinct-layout-state-is-layout-[a-f0-9]{8}/', $first_actual, $first_matches );
		preg_match( '/wp-container-test-responsive-grid-distinct-layout-state-is-layout-[a-f0-9]{8}/', $second_actual, $second_matches );

		$this->assertNotEmpty( $first_matches, "wp-container class missing in: $first_actual" );
		$this->assertNotEmpty( $second_matches, "wp-container class missing in: $second_actual" );

		$first_container_class  = $first_matches[0];
		$second_container_class = $second_matches[0];

		$this->assertNotSame( $first_container_class, $second_container_class );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $first_container_class . '{grid-template-columns:repeat(3, minmax(0, 1fr));}}',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $second_container_class . '{grid-template-columns:repeat(4, minmax(0, 1fr));}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that responsive grid layout and block gap state CSS are both generated.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_layout_state_generates_grid_columns_and_gap_css() {
		$this->ensure_block_registered(
			'test/responsive-grid-columns-gap-layout-state',
			array(),
			array(
				'layout'  => array(
					'default' => array(
						'type' => 'grid',
					),
				),
				'spacing' => array(
					'blockGap' => true,
				),
			)
		);

		add_theme_support( 'appearance-tools' );
		WP_Theme_JSON_Resolver::clean_cached_data();

		try {
			$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
			$block         = array(
				'blockName'    => 'test/responsive-grid-columns-gap-layout-state',
				'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
				'attrs'        => array(
					'layout' => array(
						'type' => 'grid',
					),
					'style'  => array(
						'@mobile' => array(
							'layout'  => array(
								'columnCount' => 3,
							),
							'spacing' => array(
								'blockGap' => '12px',
							),
						),
					),
				),
			);

			$actual = gutenberg_render_layout_support_flag( $block_content, $block );
			preg_match( '/wp-container-test-responsive-grid-columns-gap-layout-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
			$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
			$container_class   = $matches[0];
			$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

			$this->assertStringContainsString(
				'@media (width <= 480px){.' . $container_class . '{grid-template-columns:repeat(3, minmax(0, 1fr));gap:12px;}}',
				$actual_stylesheet
			);
		} finally {
			remove_theme_support( 'appearance-tools' );
			WP_Theme_JSON_Resolver::clean_cached_data();
		}
	}

	/**
	 * Tests that responsive grid block gap CSS does not repeat unchanged layout declarations.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_grid_block_gap_state_only_outputs_changed_layout_css() {
		$this->ensure_block_registered(
			'test/responsive-grid-gap-state',
			array(),
			array(
				'layout'  => array(
					'default' => array(
						'type'               => 'grid',
						'minimumColumnWidth' => '12rem',
					),
				),
				'spacing' => array(
					'blockGap' => true,
				),
			)
		);

		add_theme_support( 'appearance-tools' );
		WP_Theme_JSON_Resolver::clean_cached_data();

		try {
			$block_content = '<div class="wp-block-test"><p>One</p><p>Two</p></div>';
			$block         = array(
				'blockName'    => 'test/responsive-grid-gap-state',
				'innerContent' => array( '<div class="wp-block-test">', null, '</div>' ),
				'attrs'        => array(
					'layout' => array(
						'type'               => 'grid',
						'minimumColumnWidth' => '12rem',
					),
					'style'  => array(
						'@tablet' => array(
							'spacing' => array(
								'blockGap' => '12px',
							),
						),
					),
				),
			);

			$actual = gutenberg_render_layout_support_flag( $block_content, $block );
			preg_match( '/wp-container-test-responsive-grid-gap-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
			$this->assertNotEmpty( $matches, "wp-container class missing in: $actual" );
			$container_class   = $matches[0];
			$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

			$this->assertStringContainsString(
				'@media (480px < width <= 782px){.' . $container_class . '{gap:12px;}}',
				$actual_stylesheet
			);
			$this->assertStringNotContainsString(
				'@media (480px < width <= 782px){.' . $container_class . '{grid-template-columns:',
				$actual_stylesheet
			);
			$this->assertStringNotContainsString(
				'@media (480px < width <= 782px){.' . $container_class . '{container-type:',
				$actual_stylesheet
			);
		} finally {
			remove_theme_support( 'appearance-tools' );
			WP_Theme_JSON_Resolver::clean_cached_data();
		}
	}

	/**
	 * Tests that responsive child layout state CSS is generated.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_child_layout_state_generates_grid_span_css() {
		$this->ensure_block_registered( 'test/responsive-child-layout-state' );

		$block_content = '<p>Some text.</p>';
		$block         = array(
			'blockName'    => 'test/responsive-child-layout-state',
			'innerContent' => array( '<p>Some text.</p>' ),
			'attrs'        => array(
				'style' => array(
					'@mobile' => array(
						'layout' => array(
							'columnSpan' => '2',
						),
					),
				),
			),
			'parentLayout' => array(
				'type'        => 'grid',
				'columnCount' => 3,
			),
		);

		$actual = gutenberg_render_layout_support_flag( $block_content, $block );
		preg_match( '/wp-container-content-[a-f0-9]{8}/', $actual, $matches );
		$this->assertNotEmpty( $matches, "wp-container-content class missing in: $actual" );
		$container_content_class = $matches[0];
		$actual_stylesheet       = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $container_content_class . '{grid-column:span 2;}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that a wrapper block (markup with an inner content wrapper) receives
	 * responsive grid layout CSS scoped to the inner wrapper, not the outermost tag.
	 *
	 * Regression test for the bug where wp-states-… was added to the outer tag
	 * while the wp-container-… layout class lives on the inner wrapper, causing
	 * the responsive @media rule to apply to the wrong element.
	 *
	 * @covers ::gutenberg_render_layout_support_flag
	 */
	public function test_responsive_layout_state_targets_inner_wrapper_for_wrapper_blocks() {
		$this->ensure_block_registered(
			'test/responsive-wrapper-grid-state',
			array(),
			array(
				'layout' => array(
					'default' => array(
						'type' => 'grid',
					),
				),
			)
		);

		$block_content = '<div class="wp-block-wrapper"><div class="wp-block-wrapper__inner-container"><p>One</p></div></div>';
		$block         = array(
			'blockName'    => 'test/responsive-wrapper-grid-state',
			'innerContent' => array(
				'<div class="wp-block-wrapper"><div class="wp-block-wrapper__inner-container">',
				null,
				'</div></div>',
			),
			'attrs'        => array(
				'layout' => array(
					'type' => 'grid',
				),
				'style'  => array(
					'@mobile' => array(
						'layout' => array(
							'columnCount' => 3,
						),
					),
				),
			),
		);

		$actual = gutenberg_render_layout_support_flag( $block_content, $block );

		// The wp-container-…-is-layout-… class should land on the inner wrapper.
		$this->assertMatchesRegularExpression(
			'/<div class="wp-block-wrapper__inner-container [^"]*wp-container-test-responsive-wrapper-grid-state-is-layout-[a-f0-9]{8}/',
			$actual
		);

		preg_match( '/wp-container-test-responsive-wrapper-grid-state-is-layout-[a-f0-9]{8}/', $actual, $matches );
		$container_class   = $matches[0];
		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );

		// The responsive @media rule must target the same selector that lives on
		// the inner wrapper element.
		$this->assertStringContainsString(
			'@media (width <= 480px){.' . $container_class . '{grid-template-columns:repeat(3, minmax(0, 1fr));}}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that the unique scoped class is added to the wrapper element for a
	 * block with no descendant root selector.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_unique_class_is_added_to_wrapper_when_no_root_selector() {
		$this->ensure_block_registered( 'core/navigation-link' );

		$block_content = '<div class="wp-block-test">Hello</div>';
		$state_styles  = array( ':hover' => array( 'color' => array( 'text' => '#ff0000' ) ) );
		$block         = array(
			'blockName' => 'core/navigation-link',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles );
		$expected = '<div class="wp-block-test ' . $parts['unique_class'] . '">Hello</div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that the unique scoped class is added to the wrapper for a block
	 * whose `selectors.root` targets a descendant.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_unique_class_is_added_to_wrapper_when_root_selector_has_descendant() {
		$this->ensure_block_registered(
			'core/button',
			array( 'root' => '.wp-block-button .wp-block-button__link' )
		);

		$block_content = '<div class="wp-block-button"><a class="wp-block-button__link">Click me</a></div>';
		$state_styles  = array( ':hover' => array( 'color' => array( 'background' => '#ff00d0' ) ) );
		$block         = array(
			'blockName' => 'core/button',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles, 'core/button' );
		$expected = '<div class="wp-block-button ' . $parts['unique_class'] . '"><a class="wp-block-button__link">Click me</a></div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Integration test using the exact block markup and style attribute captured
	 * from a core/button block in the editor with Twenty Twenty-Four theme.
	 * Covers color, typography (preset font family reference), and class injection
	 * onto the wrapper element.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_button_like_block_with_hover_color_and_font_family_preset() {
		$this->ensure_block_registered(
			'core/button',
			array( 'root' => '.wp-block-button .wp-block-button__link' )
		);

		$block_content = '<div class="wp-block-button is-style-outline"><a class="wp-block-button__link has-accent-4-background-color has-text-color has-background has-link-color wp-element-button" style="color:#bdfffb">Button 2 outline</a></div>';
		$state_styles  = array(
			':hover' => array(
				'color'      => array(
					'background' => '#ff00d0',
					'text'       => '#e6ffe8',
				),
				// Font family is stored as a preset reference by the editor.
				'typography' => array(
					'fontFamily' => 'var:preset|font-family|heading',
				),
			),
		);
		$block = array(
			'blockName' => 'core/button',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles, 'core/button' );
		$expected = '<div class="wp-block-button is-style-outline ' . $parts['unique_class'] . '"><a class="wp-block-button__link has-accent-4-background-color has-text-color has-background has-link-color wp-element-button" style="color:#bdfffb">Button 2 outline</a></div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that hover border styles on a button-like block are scoped to the
	 * descendant element.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_button_like_block_with_hover_border() {
		$this->ensure_block_registered(
			'core/button',
			array( 'root' => '.wp-block-button .wp-block-button__link' )
		);

		$block_content = '<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Click</a></div>';
		$state_styles  = array(
			':hover' => array(
				'border' => array(
					'color' => '#0000ff',
					'width' => '3px',
					'style' => 'dashed',
				),
			),
		);
		$block         = array(
			'blockName' => 'core/button',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles, 'core/button' );
		$expected = '<div class="wp-block-button ' . $parts['unique_class'] . '"><a class="wp-block-button__link wp-element-button">Click</a></div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );
	}

	/**
	 * Tests that button hover width is scoped to the outer wrapper while visual
	 * styles remain scoped to the inner element.
	 *
	 * @covers ::gutenberg_render_block_states_support
	 */
	public function test_button_like_block_with_hover_width_targets_wrapper() {
		$this->ensure_block_registered(
			'core/button',
			array(
				'root'       => '.wp-block-button .wp-block-button__link',
				'dimensions' => array(
					'root'  => '.wp-block-button',
					'width' => '.wp-block-button',
				),
			)
		);

		$block_content = '<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Click</a></div>';
		$state_styles  = array(
			':hover' => array(
				'color'      => array( 'background' => '#ff00d0' ),
				'dimensions' => array( 'width' => '50%' ),
			),
		);
		$block         = array(
			'blockName' => 'core/button',
			'attrs'     => array( 'style' => $state_styles ),
		);

		$parts    = $this->build_expected_state_output( $state_styles, 'core/button' );
		$expected = '<div class="wp-block-button ' . $parts['unique_class'] . '"><a class="wp-block-button__link wp-element-button">Click</a></div>';
		$actual   = gutenberg_render_block_states_support( $block_content, $block );

		$this->assertSame( $expected, $actual );

		$actual_stylesheet = gutenberg_style_engine_get_stylesheet_from_context( 'block-supports', array( 'prettify' => false ) );
		$this->assertStringContainsString(
			'.' . $parts['unique_class'] . ':hover{width:50% !important;}',
			$actual_stylesheet
		);
		$this->assertStringContainsString(
			'.' . $parts['unique_class'] . ' .wp-block-button__link:hover{background-color:#ff00d0 !important;background-image:unset !important;}',
			$actual_stylesheet
		);
	}

	/**
	 * Tests that only the Gutenberg states filter renders block states.
	 */
	public function test_core_render_filter_is_replaced() {
		$this->assertFalse( has_filter( 'render_block', 'wp_render_block_states_support' ) );
		$this->assertSame( 10, has_filter( 'render_block', 'gutenberg_render_block_states_support' ) );
	}
}
