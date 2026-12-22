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
	 * @dataProvider data_link_relations
	 *
	 * @covers ::gutenberg_render_block_core_social_link
	 *
	 * @param bool        $open_in_new_tab Whether the parent Social Links block opens links in a new tab.
	 * @param array       $attributes      Attributes of the Social Link block to add to its service and URL.
	 * @param string|null $expected_target Expected `target` attribute, or null if there should be none.
	 * @param string|null $expected_rel    Expected `rel` attribute, or null if there should be none.
	 */
	public function test_renders_only_the_link_relation_the_user_set( $open_in_new_tab, $attributes, $expected_target, $expected_rel ) {
		$attributes = array_merge(
			array(
				'url'     => 'https://example.com/',
				'service' => 'github',
			),
			$attributes
		);

		$output = do_blocks(
			'<!-- wp:social-links ' . wp_json_encode( array( 'openInNewTab' => $open_in_new_tab ) ) . ' -->' .
			'<ul class="wp-block-social-links">' .
			'<!-- wp:social-link ' . wp_json_encode( $attributes ) . ' /-->' .
			'</ul>' .
			'<!-- /wp:social-links -->'
		);

		$processor = new WP_HTML_Tag_Processor( $output );
		$this->assertTrue( $processor->next_tag( 'a' ), 'The link should be rendered.' );
		$this->assertSame( $expected_target, $processor->get_attribute( 'target' ), 'The target should follow the new tab setting.' );
		$this->assertSame( $expected_rel, $processor->get_attribute( 'rel' ), 'The link relation should be the one the user set.' );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_link_relations() {
		return array(
			'new tab, no relation'       => array( true, array(), '_blank', null ),
			'new tab, empty relation'    => array( true, array( 'rel' => '' ), '_blank', null ),
			'new tab, custom relation'   => array( true, array( 'rel' => 'me' ), '_blank', 'me' ),
			'new tab, nofollow relation' => array( true, array( 'rel' => 'nofollow' ), '_blank', 'nofollow' ),
			'same tab, custom relation'  => array( false, array( 'rel' => 'me' ), null, 'me' ),
			'same tab, no relation'      => array( false, array(), null, null ),
		);
	}
}
