<?php
/**
 * Tests for the block editor settings of the widget editors.
 *
 * @package gutenberg
 */

/**
 * @covers ::gutenberg_add_unfiltered_html_setting_to_widget_editors
 */
class Widget_Editor_Settings_Test extends WP_UnitTestCase {
	const SETTING = '__experimentalCanUserUseUnfilteredHTML';

	public function set_up() {
		parent::set_up();

		// Core reads the `$wp_styles` global directly, which exists on every admin page.
		wp_styles();
	}

	/**
	 * @dataProvider data_widget_editor_contexts
	 *
	 * @param string $name Block editor context name.
	 */
	public function test_setting_matches_the_capability_of_the_user( $name ) {
		$context = new WP_Block_Editor_Context( array( 'name' => $name ) );

		$admin = self::factory()->user->create( array( 'role' => 'administrator' ) );
		if ( is_multisite() ) {
			grant_super_admin( $admin );
		}
		wp_set_current_user( $admin );
		$this->assertTrue( get_block_editor_settings( array(), $context )[ self::SETTING ] );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'author' ) ) );
		$this->assertFalse( get_block_editor_settings( array(), $context )[ self::SETTING ] );
	}

	/**
	 * @return array[]
	 */
	public function data_widget_editor_contexts() {
		return array(
			'widgets screen' => array( 'core/edit-widgets' ),
			'customizer'     => array( 'core/customize-widgets' ),
		);
	}

	public function test_setting_is_not_added_to_the_post_editor() {
		$context = new WP_Block_Editor_Context( array( 'name' => 'core/edit-post' ) );

		$this->assertArrayNotHasKey( self::SETTING, get_block_editor_settings( array(), $context ) );
	}
}
