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
	 * Renders the block as a dropdown with the given attributes.
	 *
	 * @param array $attributes Extra block attributes.
	 * @return string The rendered block.
	 */
	private function render_dropdown( $attributes = array() ) {
		return gutenberg_render_block_core_archives(
			array_merge(
				array(
					'displayAsDropdown' => true,
					'showLabel'         => true,
					'showPostCounts'    => false,
					'type'              => 'monthly',
				),
				$attributes
			)
		);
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
	 * Test that the dropdown label defaults to "Archives".
	 */
	public function test_render_block_core_archives_default_label() {
		$this->assertSame( 'Archives', $this->get_label_html( $this->render_dropdown() ) );
	}

	/**
	 * Test that a custom label is rendered, keeping its formatting.
	 */
	public function test_render_block_core_archives_custom_label() {
		$this->assertSame( 'Browse <strong>by month</strong>', $this->get_label_html( $this->render_dropdown( array( 'label' => 'Browse <strong>by month</strong>' ) ) ) );
	}

	/**
	 * Test that markup not allowed in post content is removed from the label.
	 */
	public function test_render_block_core_archives_label_is_sanitized() {
		$label_html = $this->get_label_html( $this->render_dropdown( array( 'label' => 'Past posts<script>alert(1)</script>' ) ) );
		$this->assertStringNotContainsString( '<script', $label_html );
		$this->assertStringStartsWith( 'Past posts', $label_html );
	}

	/**
	 * Test that an empty or invalid label falls back to the default.
	 */
	public function test_render_block_core_archives_invalid_label() {
		$this->assertSame( 'Archives', $this->get_label_html( $this->render_dropdown( array( 'label' => '' ) ) ) );
		$this->assertSame( 'Archives', $this->get_label_html( $this->render_dropdown( array( 'label' => '   ' ) ) ) );
		$this->assertSame( 'Archives', $this->get_label_html( $this->render_dropdown( array( 'label' => array( 'Past posts' ) ) ) ) );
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
		$html = gutenberg_render_block_core_archives(
			array(
				'displayAsDropdown' => false,
				'label'             => 'Past posts',
			)
		);
		$this->assertStringNotContainsString( 'Past posts', $html );
		$this->assertStringNotContainsString( '<label', $html );
	}
}
