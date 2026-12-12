<?php
/**
 * Tests the Template Part block's handling of the `theme` attribute under a child theme.
 *
 * @package WordPress
 * @subpackage Blocks
 *
 * @group blocks
 */
class Tests_Blocks_RenderTemplatePartChildTheme extends WP_UnitTestCase {

	/**
	 * A template part file provided by the parent theme and not by the child theme.
	 */
	const INHERITED_SLUG = 'small-header';

	/**
	 * Text rendered by the parent theme's `parts/small-header.html`.
	 */
	const INHERITED_CONTENT = 'Small Header Template Part';

	public function set_up() {
		parent::set_up();
		switch_theme( 'block-theme-child' );
	}

	public function tear_down() {
		switch_theme( WP_DEFAULT_THEME );
		parent::tear_down();
	}

	/**
	 * Guards the fixtures the rest of the tests rely on: the template part file
	 * is provided by the parent theme alone.
	 */
	public function test_child_theme_inherits_the_template_part_file_from_its_parent() {
		$this->assertSame( 'block-theme-child', get_stylesheet(), 'The child theme should be active.' );
		$this->assertSame( 'block-theme', get_template(), 'The parent theme should be the template.' );
		$this->assertFileExists( get_template_directory() . '/parts/' . self::INHERITED_SLUG . '.html' );
		$this->assertFileDoesNotExist( get_stylesheet_directory() . '/parts/' . self::INHERITED_SLUG . '.html' );
	}

	public function test_renders_inherited_template_part_without_a_theme_attribute() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"' . self::INHERITED_SLUG . '"} /-->' );

		$this->assertStringContainsString( self::INHERITED_CONTENT, $output );
	}

	public function test_renders_inherited_template_part_when_the_theme_attribute_names_the_child_theme() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"' . self::INHERITED_SLUG . '","theme":"block-theme-child"} /-->' );

		$this->assertStringContainsString( self::INHERITED_CONTENT, $output );
	}

	/**
	 * A child theme's template parts are namespaced under the child theme, so a
	 * `theme` attribute naming the parent theme refers to a part of the active theme.
	 *
	 * @ticket https://github.com/WordPress/gutenberg/issues/50095
	 */
	public function test_renders_inherited_template_part_when_the_theme_attribute_names_the_parent_theme() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"' . self::INHERITED_SLUG . '","theme":"block-theme"} /-->' );

		$this->assertStringContainsString( self::INHERITED_CONTENT, $output );
	}

	/**
	 * A `theme` attribute naming a theme that is neither the active theme nor its
	 * parent still renders nothing, as before.
	 */
	public function test_renders_nothing_when_the_theme_attribute_names_an_unrelated_theme() {
		$output = do_blocks( '<!-- wp:template-part {"slug":"' . self::INHERITED_SLUG . '","theme":"block-theme-child-no-theme-json"} /-->' );

		$this->assertStringNotContainsString( self::INHERITED_CONTENT, $output );
	}
}
