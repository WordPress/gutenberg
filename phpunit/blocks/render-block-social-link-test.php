<?php
/**
 * Social Link block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Social Link block.
 *
 * @group blocks
 */
class Render_Block_Social_Link_Test extends WP_UnitTestCase {

	/**
	 * Tests the fallback for blank labels and preservation of meaningful labels.
	 *
	 * @covers ::gutenberg_render_block_core_social_link
	 */
	public function test_label_fallback() {
		$cases = array(
			array( null, 'WordPress' ),
			array( '', 'WordPress' ),
			array( '  ', 'WordPress' ),
			array( "\u{00A0}", 'WordPress' ),
			array( "\u{202F}\u{2007}", 'WordPress' ),
			array( "\u{FEFF}", 'WordPress' ),
			array( "\u{0085}", "\u{0085}" ),
			array( "\u{180E}", "\u{180E}" ),
			array( '0', '0' ),
			array( 'Sample Profile', 'Sample Profile' ),
		);

		foreach ( array( false, true ) as $show_labels ) {
			foreach ( $cases as list( $label, $expected ) ) {
				$attributes = array(
					'url'     => 'https://example.invalid/profile',
					'service' => 'wordpress',
				);
				if ( null !== $label ) {
					$attributes['label'] = $label;
				}
				$content = sprintf(
					'<!-- wp:social-links %1$s --><ul class="wp-block-social-links"><!-- wp:social-link %2$s /--></ul><!-- /wp:social-links -->',
					wp_json_encode( array( 'showLabels' => $show_labels ) ),
					wp_json_encode( $attributes )
				);
				$class   = 'wp-block-social-link-label' . ( $show_labels ? '' : ' screen-reader-text' );
				$this->assertStringContainsString(
					'<span class="' . $class . '">' . esc_html( $expected ) . '</span>',
					do_blocks( $content )
				);
			}
		}
	}
}
