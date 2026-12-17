<?php
/**
 * Tests for the styles of the editor UI that renders inside the canvas.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_add_canvas_ui_styles
 */
class Gutenberg_Canvas_UI_Styles_Test extends WP_UnitTestCase {
	public function test_adds_ui_styles_and_restores_the_enqueued_styles() {
		$styles   = wp_styles();
		$done     = $styles->done;
		$settings = gutenberg_add_canvas_ui_styles( array( '__unstableResolvedAssets' => array( 'styles' => 'canvas' ) ) );
		$assets   = $settings['__unstableResolvedAssets'];

		$this->assertSame( 'canvas', $assets['styles'] );
		$this->assertStringContainsString( "id='wp-components-css'", str_replace( '"', "'", $assets['uiStyles'] ) );
		$this->assertStringContainsString( "id='wp-block-editor-content-css'", str_replace( '"', "'", $assets['uiStyles'] ) );
		$this->assertStringContainsString( "id='wp-block-library-editor-css'", str_replace( '"', "'", $assets['uiStyles'] ) );
		$this->assertStringNotContainsString( 'wp-reset-editor-styles', $assets['uiStyles'] );
		$this->assertSame( $styles, wp_styles() );
		$this->assertSame( $done, wp_styles()->done );
	}
}
