<?php
/**
 * Tests for the core Social Link block renderer.
 *
 * @package gutenberg
 * @subpackage block-library
 */

/**
 * @covers ::gutenberg_block_core_social_link_get_icon
 */
class Render_Block_Social_Link_Test extends WP_UnitTestCase {
	/**
	 * @dataProvider data_services
	 *
	 * @param string $service Service name.
	 */
	public function test_service_icon_is_hidden_from_assistive_technology( $service ) {
		$processor = new WP_HTML_Tag_Processor( gutenberg_block_core_social_link_get_icon( $service ) );

		$this->assertTrue( $processor->next_tag( 'svg' ), "The $service icon is not an SVG." );
		$this->assertSame( 'true', $processor->get_attribute( 'aria-hidden' ), "The $service icon is missing aria-hidden." );
		$this->assertSame( 'false', $processor->get_attribute( 'focusable' ), "The $service icon is missing focusable." );
	}

	/**
	 * Data provider for test_service_icon_is_hidden_from_assistive_technology().
	 *
	 * Includes an unknown service, which falls back to the share icon.
	 *
	 * @return array
	 */
	public function data_services() {
		$services   = array_keys( gutenberg_block_core_social_link_services() );
		$services[] = 'not-a-service';

		$data = array();
		foreach ( $services as $service ) {
			$data[ $service ] = array( $service );
		}

		return $data;
	}
}
