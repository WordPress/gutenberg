<?php
/**
 * Breadcrumbs block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Breadcrumbs block.
 *
 * @group blocks
 *
 * @covers ::gutenberg_render_block_core_breadcrumbs
 * @covers ::gutenberg_block_core_breadcrumbs_get_hierarchical_post_type_breadcrumbs
 */
class Tests_Blocks_Render_Breadcrumbs extends WP_UnitTestCase {

	/**
	 * Creates a published grandparent page, a parent page with the given
	 * status, and a published child page.
	 *
	 * @param string $parent_status Post status of the parent page.
	 * @return int ID of the child page.
	 */
	private function create_page_hierarchy( $parent_status ) {
		$grandparent_id = self::factory()->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'post_title'  => 'Grandparent Page',
				'post_name'   => 'grandparent-page',
			)
		);

		$parent_args = array(
			'post_type'   => 'page',
			'post_status' => $parent_status,
			'post_title'  => 'Parent Page',
			'post_name'   => 'parent-page',
			'post_parent' => $grandparent_id,
		);
		if ( 'future' === $parent_status ) {
			$parent_args['post_date'] = gmdate( 'Y-m-d H:i:s', strtotime( '+1 week' ) );
		}
		$parent_id = self::factory()->post->create( $parent_args );

		return self::factory()->post->create(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'post_title'  => 'Child Page',
				'post_name'   => 'child-page',
				'post_parent' => $parent_id,
			)
		);
	}

	/**
	 * Renders a Breadcrumbs block while viewing the given post.
	 *
	 * @param int $post_id Post to view.
	 * @return string Rendered block.
	 */
	private function render_block( $post_id ) {
		$this->go_to( get_permalink( $post_id ) );
		$GLOBALS['post'] = get_post( $post_id );

		return do_blocks( '<!-- wp:breadcrumbs /-->' );
	}

	/**
	 * Ancestors that the visitor cannot view should be left out of the trail,
	 * while the viewable ancestors around them are kept.
	 *
	 * @dataProvider data_unviewable_statuses
	 *
	 * @param string $parent_status Post status of the parent page.
	 */
	public function test_hides_ancestors_the_visitor_cannot_view( $parent_status ) {
		$child_id = $this->create_page_hierarchy( $parent_status );

		$output = $this->render_block( $child_id );

		// Matches the parent's title with or without a prefix such as "Private: ".
		$this->assertDoesNotMatchRegularExpression( '/>[^<]*\bParent Page</', $output );
		$this->assertStringContainsString( 'Grandparent Page', $output );
		$this->assertStringContainsString( 'Child Page', $output );
	}

	/**
	 * Data provider.
	 *
	 * @return array[]
	 */
	public function data_unviewable_statuses() {
		return array(
			'private' => array( 'private' ),
			'draft'   => array( 'draft' ),
			'pending' => array( 'pending' ),
			'future'  => array( 'future' ),
		);
	}

	/**
	 * A logged-in user who cannot read a private ancestor should not see it.
	 */
	public function test_hides_private_ancestor_from_user_who_cannot_read_it() {
		$child_id = $this->create_page_hierarchy( 'private' );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );

		$output = $this->render_block( $child_id );

		$this->assertDoesNotMatchRegularExpression( '/>[^<]*\bParent Page</', $output );
		$this->assertStringContainsString( 'Grandparent Page', $output );
	}

	/**
	 * A logged-in user who can read a private ancestor should still see it.
	 */
	public function test_shows_private_ancestor_to_user_who_can_read_it() {
		$child_id = $this->create_page_hierarchy( 'private' );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );

		$output = $this->render_block( $child_id );

		$this->assertStringContainsString( 'Private: Parent Page', $output );
		$this->assertStringContainsString( 'Grandparent Page', $output );
	}

	/**
	 * Published ancestors should be shown to every visitor.
	 */
	public function test_shows_published_ancestors() {
		$child_id = $this->create_page_hierarchy( 'publish' );

		$output = $this->render_block( $child_id );

		$this->assertStringContainsString( 'Grandparent Page', $output );
		$this->assertStringContainsString( '>Parent Page<', $output );
		$this->assertStringContainsString( 'Child Page', $output );
	}
}
