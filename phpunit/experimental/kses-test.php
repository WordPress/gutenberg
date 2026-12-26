<?php
/**
 * Tests for Gutenberg's global styles kses filters.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_override_core_kses_init_filters
 */
class Gutenberg_Kses_Global_Styles_Filters_Test extends WP_UnitTestCase {

	/**
	 * Global styles stay filtered for a user without `unfiltered_html`, but not
	 * for an administrator set after them, as when a REST request authenticates
	 * after `init`.
	 */
	public function test_global_styles_filter_follows_current_user() {
		$admin_id = self::factory()->user->create( array( 'role' => 'administrator' ) );
		if ( is_multisite() ) {
			grant_super_admin( $admin_id );
		}

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 9, has_filter( 'content_save_pre', 'gutenberg_filter_global_styles_post' ) );

		// A user set during `init`, between core's `kses_init()` and this function, makes it run twice in a row.
		gutenberg_override_core_kses_init_filters();
		$this->assertSame( 9, has_filter( 'content_save_pre', 'gutenberg_filter_global_styles_post' ) );

		wp_set_current_user( $admin_id );
		$this->assertFalse( has_filter( 'content_save_pre', 'gutenberg_filter_global_styles_post' ) );
	}
}
