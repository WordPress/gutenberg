<?php
/**
 * Tests for filling Slot blocks from the Override blocks inside a Pattern or
 * Template Part block.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @group blocks
 */
class Tests_Blocks_RenderBlockSlots extends WP_UnitTestCase {

	/**
	 * A synced pattern or template part: a header and a "Main" Slot.
	 */
	const SOURCE_CONTENT = '<!-- wp:paragraph --><p>Header</p><!-- /wp:paragraph --><!-- wp:slot {"name":"Main"} --><div class="wp-block-slot"><!-- wp:paragraph --><p>Default content</p><!-- /wp:paragraph --></div><!-- /wp:slot -->';

	/**
	 * An Override block that fills the "Main" Slot.
	 */
	const MAIN_OVERRIDE = '<!-- wp:override {"name":"Main"} --><!-- wp:paragraph --><p>Instance content</p><!-- /wp:paragraph --><!-- /wp:override -->';

	public function set_up() {
		parent::set_up();
		add_filter( 'pre_get_block_file_template', array( $this, 'filter_pre_get_block_file_template' ), 10, 3 );
	}

	public function tear_down() {
		remove_filter( 'pre_get_block_file_template', array( $this, 'filter_pre_get_block_file_template' ), 10 );
		parent::tear_down();
	}

	/**
	 * Stands in for a theme's `parts/shell.html` file.
	 *
	 * @param WP_Block_Template|null $block_template The template, if already found.
	 * @param string                 $id             The template ID.
	 * @param string                 $template_type  The template type.
	 * @return WP_Block_Template|null The template.
	 */
	public function filter_pre_get_block_file_template( $block_template, $id, $template_type ) {
		if ( 'wp_template_part' !== $template_type || get_stylesheet() . '//shell' !== $id ) {
			return $block_template;
		}

		$template          = new WP_Block_Template();
		$template->id      = $id;
		$template->theme   = get_stylesheet();
		$template->slug    = 'shell';
		$template->type    = 'wp_template_part';
		$template->content = self::SOURCE_CONTENT;
		$template->area    = WP_TEMPLATE_PART_AREA_UNCATEGORIZED;

		return $template;
	}

	public function test_template_part_fills_slot_with_override_block() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"shell"} -->' . self::MAIN_OVERRIDE . '<!-- /wp:template-part -->' );

		$this->assertStringContainsString( 'Header', $output );
		$this->assertStringContainsString( 'Instance content', $output );
		$this->assertStringNotContainsString( 'Default content', $output );
		$this->assertSame( 1, substr_count( $output, 'Instance content' ), 'The Override block should not be rendered on its own.' );
	}

	public function test_template_part_without_override_blocks_shows_slot_content() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"shell"} /-->' );

		$this->assertStringContainsString( 'Default content', $output );
	}

	public function test_template_part_ignores_override_block_for_missing_slot() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"shell"} --><!-- wp:override {"name":"Gone"} --><!-- wp:paragraph --><p>Unused content</p><!-- /wp:paragraph --><!-- /wp:override --><!-- /wp:template-part -->' );

		$this->assertStringContainsString( 'Default content', $output );
		$this->assertStringNotContainsString( 'Unused content', $output );
	}

	public function test_pattern_block_fills_slot_with_override_block() {
		$pattern_id = self::factory()->post->create(
			array(
				'post_type'    => 'wp_block',
				'post_status'  => 'publish',
				'post_title'   => 'Shell',
				'post_content' => self::SOURCE_CONTENT,
			)
		);

		$output = do_blocks( '<!-- wp:block {"ref":' . $pattern_id . '} -->' . self::MAIN_OVERRIDE . '<!-- /wp:block -->' );

		$this->assertStringContainsString( 'Header', $output );
		$this->assertStringContainsString( 'Instance content', $output );
		$this->assertStringNotContainsString( 'Default content', $output );
		$this->assertSame( 1, substr_count( $output, 'Instance content' ), 'The Override block should not be rendered on its own.' );
	}

	public function test_get_block_slot_fills_reads_override_blocks() {
		$inner_blocks = parse_blocks( self::MAIN_OVERRIDE . '<!-- wp:paragraph --><p>Not an override</p><!-- /wp:paragraph --><!-- wp:override {"name":"Main"} --><!-- wp:paragraph --><p>Duplicate</p><!-- /wp:paragraph --><!-- /wp:override --><!-- wp:override --><!-- /wp:override -->' );

		$fills = wp_get_block_slot_fills( $inner_blocks );

		$this->assertSame( array( 'Main' ), array_keys( $fills ) );
		$this->assertStringContainsString( 'Instance content', serialize_blocks( $fills['Main'] ) );
	}

	public function test_fill_block_slots_fills_first_slot_and_skips_nested_owners() {
		$blocks = parse_blocks(
			'<!-- wp:slot {"name":"Main"} --><div class="wp-block-slot"><!-- wp:paragraph --><p>First</p><!-- /wp:paragraph --></div><!-- /wp:slot -->' .
			'<!-- wp:slot {"name":"Main"} --><div class="wp-block-slot"><!-- wp:paragraph --><p>Second</p><!-- /wp:paragraph --></div><!-- /wp:slot -->' .
			'<!-- wp:template-part {"slug":"inner"} --><!-- wp:slot {"name":"Main"} --><div class="wp-block-slot"></div><!-- /wp:slot --><!-- /wp:template-part -->' .
			'<!-- wp:slot {"name":"Empty"} --><div class="wp-block-slot"></div><!-- /wp:slot -->'
		);
		$fills  = wp_get_block_slot_fills( parse_blocks( self::MAIN_OVERRIDE . '<!-- wp:override {"name":"Empty"} --><!-- wp:paragraph --><p>Was empty</p><!-- /wp:paragraph --><!-- /wp:override -->' ) );

		$output = serialize_blocks( wp_fill_block_slots( $blocks, $fills ) );

		$this->assertStringNotContainsString( 'First', $output );
		$this->assertStringContainsString( 'Second', $output );
		$this->assertSame( 1, substr_count( $output, 'Instance content' ), 'Only the first Slot with a name should be filled.' );
		$this->assertStringContainsString( '<div class="wp-block-slot"><!-- wp:paragraph --><p>Was empty</p><!-- /wp:paragraph --></div>', $output, 'An empty Slot should keep its wrapper.' );
	}
}
