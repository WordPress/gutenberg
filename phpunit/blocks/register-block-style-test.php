<?php
/**
 * Tests for `gutenberg_register_block_style`.
 *
 * @package gutenberg
 */

/**
 * Tests for Gutenberg's extended block style registration function.
 *
 * @group blocks
 */
class Tests_Blocks_Register_Block_Style extends WP_UnitTestCase {
	/**
	 * Tests `gutenberg_register_block_style` registers block style
	 * across multiple block types.
	 */
	public function test_gutenberg_register_block_style() {
		$block_types      = array( 'core/group', 'core/columns', 'core/cover' );
		$style_properties = array(
			'name'  => 'fancy',
			'label' => 'Fancy',
		);

		gutenberg_register_block_style( $block_types, $style_properties );
		$registry = WP_Block_Styles_Registry::get_instance();

		$this->assertTrue( $registry->is_registered( 'core/group', 'fancy' ) );
		$this->assertTrue( $registry->is_registered( 'core/columns', 'fancy' ) );
		$this->assertTrue( $registry->is_registered( 'core/cover', 'fancy' ) );
	}

	/**
	 * Tests that `additional_css_classes` is passed to the editor.
	 */
	public function test_additional_css_classes_are_passed_to_the_editor() {
		register_block_style(
			'core/quote',
			array(
				'name'                   => 'ui-kit',
				'label'                  => 'UI Kit',
				'additional_css_classes' => 'ui-kit--quote ui-kit--quote--primary',
			)
		);

		gutenberg_enqueue_editor_block_styles_assets();
		$inline_script = wp_scripts()->get_inline_script_data( 'wp-block-styles' );

		unregister_block_style( 'core/quote', 'ui-kit' );
		wp_deregister_script( 'wp-block-styles' );

		$this->assertStringContainsString(
			'"additionalCSSClasses":"ui-kit--quote ui-kit--quote--primary"',
			$inline_script
		);
	}
}
