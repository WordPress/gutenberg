<?php
/**
 * Template Slot block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Template Slot block.
 *
 * @group blocks
 *
 * @covers ::gutenberg_render_block_core_template_slot
 */
class Tests_Blocks_Render_Template_Slot extends WP_UnitTestCase {

	/**
	 * Whether the test registered the block, because the experiment it belongs
	 * to is not enabled.
	 *
	 * @var bool
	 */
	private $registered_block = false;

	public function set_up() {
		parent::set_up();

		if ( ! WP_Block_Type_Registry::get_instance()->is_registered( 'core/template-slot' ) ) {
			gutenberg_register_block_core_template_slot();
			$this->registered_block = true;
		}
	}

	public function tear_down() {
		if ( $this->registered_block ) {
			unregister_block_type( 'core/template-slot' );
			$this->registered_block = false;
		}

		parent::tear_down();
	}

	public function test_should_render_nothing_when_empty(): void {
		$this->assertSame( '', do_blocks( '<!-- wp:template-slot /-->' ) );
	}

	public function test_should_render_nothing_when_inner_blocks_render_nothing(): void {
		$block_content = <<<'BLOCK_CONTENT'
			<!-- wp:template-slot -->
			<!-- /wp:template-slot -->
		BLOCK_CONTENT;

		$this->assertSame( '', trim( do_blocks( $block_content ) ) );
	}

	public function test_should_render_inner_blocks_in_wrapper(): void {
		$block_content = <<<'BLOCK_CONTENT'
			<!-- wp:template-slot -->
			<!-- wp:paragraph -->
			<p>Shown on its own.</p>
			<!-- /wp:paragraph -->
			<!-- /wp:template-slot -->
		BLOCK_CONTENT;

		$processor = new WP_HTML_Tag_Processor( do_blocks( $block_content ) );

		$this->assertTrue( $processor->next_tag( 'DIV' ) );
		$this->assertTrue( $processor->has_class( 'wp-block-template-slot' ) );
		$this->assertTrue( $processor->next_tag( 'P' ) );
	}

	public function test_should_apply_anchor_and_align_to_wrapper(): void {
		$block_content = <<<'BLOCK_CONTENT'
			<!-- wp:template-slot {"anchor":"main","align":"wide"} -->
			<!-- wp:paragraph -->
			<p>Shown on its own.</p>
			<!-- /wp:paragraph -->
			<!-- /wp:template-slot -->
		BLOCK_CONTENT;

		$processor = new WP_HTML_Tag_Processor( do_blocks( $block_content ) );

		$this->assertTrue( $processor->next_tag( 'DIV' ) );
		$this->assertSame( 'main', $processor->get_attribute( 'id' ) );
		$this->assertTrue( $processor->has_class( 'alignwide' ) );
	}
}
