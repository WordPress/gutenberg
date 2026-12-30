<?php
/**
 * Archives block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Archives block.
 *
 * @group blocks
 *
 * @covers ::render_block_core_archives
 */
class Render_Block_Archives_Test extends WP_UnitTestCase {

	/**
	 * Setup method.
	 */
	public static function wpSetUpBeforeClass() {
		self::factory()->post->create();
	}

	/**
	 * Renders the block with the given attributes.
	 *
	 * @param array $attributes Block attributes.
	 * @return string The rendered block.
	 */
	private function render_archives( $attributes = array() ) {
		$block = new WP_Block(
			array(
				'blockName' => 'core/archives',
				'attrs'     => $attributes,
			)
		);
		return $block->render();
	}

	/**
	 * Renders the block as a dropdown with the given attributes.
	 *
	 * @param array $attributes Extra block attributes.
	 * @return string The rendered block.
	 */
	private function render_dropdown( $attributes = array() ) {
		return $this->render_archives( array_merge( array( 'displayAsDropdown' => true ), $attributes ) );
	}

	/**
	 * Returns the inner HTML of the dropdown label.
	 *
	 * @param string $html The rendered block.
	 * @return string The label's inner HTML.
	 */
	private function get_label_html( $html ) {
		$this->assertSame( 1, preg_match( '/<label[^>]*class="wp-block-archives__label[^"]*"[^>]*>(.*?)<\/label>/s', $html, $matches ) );
		return $matches[1];
	}

	/**
	 * Test the text of the dropdown label.
	 *
	 * @dataProvider data_label
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $expected   The expected inner HTML of the label.
	 */
	public function test_render_block_core_archives_label( $attributes, $expected ) {
		$this->assertSame( $expected, $this->get_label_html( $this->render_dropdown( $attributes ) ) );
	}

	/**
	 * Data provider for test_render_block_core_archives_label().
	 *
	 * @return array[]
	 */
	public function data_label() {
		return array(
			'default'    => array( array(), 'Archives' ),
			'custom'     => array( array( 'label' => 'Browse <strong>by month</strong>' ), 'Browse <strong>by month</strong>' ),
			'sanitized'  => array( array( 'label' => 'Past <em onclick="alert(1)">posts</em>' ), 'Past <em>posts</em>' ),
			'empty'      => array( array( 'label' => '' ), 'Archives' ),
			'whitespace' => array( array( 'label' => '   ' ), 'Archives' ),
			'non-string' => array( array( 'label' => array( 'Past posts' ) ), 'Archives' ),
		);
	}

	/**
	 * Test that a hidden label still carries the custom text for screen readers.
	 */
	public function test_render_block_core_archives_hidden_label() {
		$html = $this->render_dropdown(
			array(
				'label'     => 'Past posts',
				'showLabel' => false,
			)
		);
		$this->assertStringContainsString( 'wp-block-archives__label screen-reader-text', $html );
		$this->assertSame( 'Past posts', $this->get_label_html( $html ) );
	}

	/**
	 * Test that the label is not used when the archives are shown as a list.
	 */
	public function test_render_block_core_archives_list_ignores_label() {
		$html = $this->render_archives( array( 'label' => 'Past posts' ) );
		$this->assertStringNotContainsString( 'Past posts', $html );
		$this->assertStringNotContainsString( '<label', $html );
	}
}
