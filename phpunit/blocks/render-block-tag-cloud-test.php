<?php
/**
 * Tag Cloud block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Tag Cloud block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Tag_Cloud extends WP_UnitTestCase {

	/**
	 * @covers ::gutenberg_render_block_core_tag_cloud
	 *
	 * @dataProvider data_tag_name
	 *
	 * @param array       $attributes     Block attributes.
	 * @param string      $expected_tag   The expected wrapper tag.
	 * @param string|null $expected_label The expected accessible name.
	 */
	public function test_tag_name_sets_the_wrapper( $attributes, $expected_tag, $expected_label ) {
		self::factory()->post->create( array( 'tags_input' => array( 'Tag cloud test term' ) ) );

		$block = new WP_Block(
			array(
				'blockName' => 'core/tag-cloud',
				'attrs'     => $attributes,
			)
		);

		$processor = new WP_HTML_Tag_Processor( $block->render() );

		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( $expected_tag, $processor->get_tag() );
		$this->assertSame( $expected_label, $processor->get_attribute( 'aria-label' ) );
		if ( 'NAV' === $expected_tag ) {
			$this->assertTrue( $processor->next_tag() );
			$this->assertSame( 'P', $processor->get_tag() );
		}
		$this->assertTrue( $processor->has_class( 'wp-block-tag-cloud' ) );
		$this->assertTrue( $processor->next_tag() );
		$this->assertSame( 'A', $processor->get_tag() );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_tag_name() {
		return array(
			'default'     => array( array(), 'NAV', 'Tags' ),
			'without nav' => array( array( 'tagName' => 'p' ), 'P', null ),
		);
	}
}
