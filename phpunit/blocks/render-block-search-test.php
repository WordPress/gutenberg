<?php
/**
 * Tests for the core Search block renderer.
 *
 * @package gutenberg
 * @subpackage block-library
 */

/**
 * @covers ::gutenberg_render_block_core_search
 */
class Render_Block_Search_Test extends WP_UnitTestCase {
	/**
	 * @var array|null
	 */
	private $original_block_to_render;

	public function set_up() {
		parent::set_up();

		$this->original_block_to_render     = WP_Block_Supports::$block_to_render;
		WP_Block_Supports::$block_to_render = array(
			'blockName' => 'core/search',
			'attrs'     => array(),
		);
	}

	public function tear_down() {
		WP_Block_Supports::$block_to_render = $this->original_block_to_render;

		parent::tear_down();
	}

	public function test_shadow_follows_border_on_the_input_and_button() {
		$output = gutenberg_render_block_core_search(
			array(
				'label'          => 'Search',
				'buttonText'     => 'Search',
				'buttonPosition' => 'button-outside',
				'placeholder'    => '',
				'style'          => array(
					'border' => array( 'width' => '2px' ),
					'shadow' => 'var:preset|shadow|natural',
				),
			)
		);

		$processor = new WP_HTML_Tag_Processor( $output );
		$this->assertTrue( $processor->next_tag( 'input' ) );
		$this->assertSame( 'border-width: 2px;box-shadow:var(--wp--preset--shadow--natural)', $processor->get_attribute( 'style' ) );
		$this->assertTrue( $processor->next_tag( 'button' ) );
		$this->assertSame( 'border-width: 2px;box-shadow:var(--wp--preset--shadow--natural)', $processor->get_attribute( 'style' ) );
	}

	/**
	 * Returns the name and value of every hidden input in the rendered markup.
	 *
	 * @param string $markup Rendered block markup.
	 * @return array[] List of `array( name, value )` pairs.
	 */
	private function get_hidden_inputs( string $markup ): array {
		$inputs    = array();
		$processor = new WP_HTML_Tag_Processor( $markup );
		while ( $processor->next_tag( 'INPUT' ) ) {
			if ( 'hidden' === $processor->get_attribute( 'type' ) ) {
				$inputs[] = array( $processor->get_attribute( 'name' ), $processor->get_attribute( 'value' ) );
			}
		}
		return $inputs;
	}

	public function test_should_render_a_hidden_input_for_a_scalar_query_param(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":"page"}} /-->' );

		$this->assertSame(
			array( array( 'post_type', 'page' ) ),
			$this->get_hidden_inputs( $rendered )
		);
	}

	public function test_should_render_a_hidden_input_per_value_for_an_array_query_param(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":["post","page"]}} /-->' );

		$this->assertSame(
			array(
				array( 'post_type[]', 'post' ),
				array( 'post_type[]', 'page' ),
			),
			$this->get_hidden_inputs( $rendered )
		);
	}

	public function test_should_skip_nested_array_values_in_query_params(): void {
		$rendered = do_blocks( '<!-- wp:search {"query":{"post_type":["post",["page"]]}} /-->' );

		$this->assertSame(
			array( array( 'post_type[]', 'post' ) ),
			$this->get_hidden_inputs( $rendered )
		);
	}

	/**
	 * The button-only block must keep the attributes of its collapsed state
	 * once the Interactivity API has processed its directives on the server.
	 */
	public function test_button_only_keeps_its_collapsed_attributes_after_directive_processing(): void {
		$rendered = do_blocks( '<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' );

		$processor = new WP_HTML_Tag_Processor( $rendered );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__input' ) ) );
		$input_id = $processor->get_attribute( 'id' );
		$this->assertSame( 'true', $processor->get_attribute( 'aria-hidden' ) );
		$this->assertSame( '-1', $processor->get_attribute( 'tabindex' ) );

		$this->assertTrue( $processor->next_tag( 'BUTTON' ) );
		$this->assertSame( 'Expand search field', $processor->get_attribute( 'aria-label' ) );
		$this->assertSame( $input_id, $processor->get_attribute( 'aria-controls' ) );
		$this->assertSame( 'false', $processor->get_attribute( 'aria-expanded' ) );
		$this->assertSame( 'button', $processor->get_attribute( 'type' ) );
	}

	/**
	 * Each button-only block must resolve its own input, and a block with a
	 * visible input must be left as it is.
	 */
	public function test_each_button_only_block_controls_its_own_input(): void {
		$rendered = do_blocks(
			'<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' .
			'<!-- wp:search {"buttonPosition":"button-outside"} /-->' .
			'<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->'
		);

		$input_ids      = array();
		$controlled_ids = array();
		$types          = array();
		$processor      = new WP_HTML_Tag_Processor( $rendered );
		while ( $processor->next_tag() ) {
			if ( 'INPUT' === $processor->get_tag() && $processor->has_class( 'wp-block-search__input' ) ) {
				$input_ids[] = $processor->get_attribute( 'id' );
			}
			if ( 'BUTTON' === $processor->get_tag() ) {
				$controlled_ids[] = $processor->get_attribute( 'aria-controls' );
				$types[]          = $processor->get_attribute( 'type' );
			}
		}

		$this->assertCount( 3, $input_ids );
		$this->assertSame( array( $input_ids[0], null, $input_ids[2] ), $controlled_ids );
		$this->assertSame( array( 'button', 'submit', 'button' ), $types );
	}

	/**
	 * The attributes set by the render function are what is left when the
	 * directives aren't processed, so they must be correct on their own.
	 */
	public function test_button_only_controls_its_input_when_directives_are_not_processed(): void {
		add_filter( 'interactivity_process_directives', '__return_false' );

		$rendered = do_blocks( '<!-- wp:search {"buttonPosition":"button-only","buttonUseIcon":true} /-->' );

		$processor = new WP_HTML_Tag_Processor( $rendered );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-search__input' ) ) );
		$input_id = $processor->get_attribute( 'id' );

		$this->assertTrue( $processor->next_tag( 'BUTTON' ) );
		$this->assertSame( $input_id, $processor->get_attribute( 'aria-controls' ) );
	}
}
