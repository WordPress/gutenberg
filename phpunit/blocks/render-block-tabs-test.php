<?php
/**
 * Tabs block rendering tests.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests for the Tabs block.
 *
 * @group blocks
 */
class Tests_Blocks_Render_Tabs extends WP_UnitTestCase {

	/**
	 * @covers ::block_core_tabs_render_callback
	 * @covers ::block_core_tab_list_render_callback
	 */
	public function test_should_add_tab_list_aria_label_from_attribute(): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs -->
			<div class="wp-block-tabs"><!-- wp:tab-list {"ariaLabel":"Product details"} -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$rendered_block = do_blocks( $tabs_block );

		$processor = new WP_HTML_Tag_Processor( $rendered_block );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-tab-list' ) ) );
		$this->assertSame( 'Product details', $processor->get_attribute( 'aria-label' ) );
	}

	/**
	 * @covers ::block_core_tabs_render_callback
	 * @covers ::block_core_tab_list_render_callback
	 */
	public function test_should_add_default_tab_list_aria_label(): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$rendered_block = do_blocks( $tabs_block );

		$processor = new WP_HTML_Tag_Processor( $rendered_block );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-tab-list' ) ) );
		$this->assertSame( 'Tabbed content', $processor->get_attribute( 'aria-label' ) );
	}

	/**
	 * @covers ::block_core_tabs_provide_context
	 * @covers ::block_core_tab_list_render_callback
	 * @covers ::block_core_tab_panel_render
	 */
	public function test_should_number_tabs_and_tab_ids_from_one(): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$first_block  = do_blocks( $tabs_block );
		$second_block = do_blocks( $tabs_block );

		// Another block on the page consumes the shared `wp_unique_id()` counter.
		wp_unique_id( 'unrelated-' );

		$third_block = do_blocks( $tabs_block );

		$instances = array( $first_block, $second_block, $third_block );
		$ids       = array();

		foreach ( $instances as $rendered_block ) {
			$context      = $this->get_tabs_context( $rendered_block );
			$ids[]        = $context['tabsId'] ?? '';
			$rendered_ids = $this->get_rendered_tab_ids( $rendered_block );

			foreach ( $context['tabsList'] ?? array() as $tab_id ) {
				$this->assertContains( 'tab__' . $tab_id, $rendered_ids['buttons'] );
				$this->assertContains( $tab_id, $rendered_ids['panels'] );
			}
		}

		$this->assertSame( $ids, array_unique( $ids ), 'Each render should have its own instance ID.' );
	}

	/**
	 * A tabs block with an anchor can be rendered more than once on a page,
	 * for example from a synced pattern inserted twice. Every render should
	 * get its own tab and panel IDs, matched up with its own buttons.
	 *
	 * @covers ::block_core_tabs_provide_context
	 * @covers ::block_core_tab_list_render_callback
	 * @covers ::block_core_tab_panel_render
	 */
	public function test_should_give_each_render_of_an_anchored_block_its_own_tab_ids(): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs {"anchor":"rendered-twice"} -->
			<div class="wp-block-tabs" id="rendered-twice"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$renders = array( do_blocks( $tabs_block ), do_blocks( $tabs_block ) );
		$ids     = array();

		foreach ( $renders as $index => $rendered_block ) {
			$processor = new WP_HTML_Tag_Processor( $rendered_block );
			$processor->next_tag( array( 'class_name' => 'wp-block-tabs' ) );
			$context = json_decode( (string) $processor->get_attribute( 'data-wp-context' ), true );

			$controls = array();
			while ( $processor->next_tag( array( 'tag_name' => 'button' ) ) ) {
				$controls[] = $processor->get_attribute( 'aria-controls' );
				$ids[]      = $processor->get_attribute( 'id' );
			}

			$processor = new WP_HTML_Tag_Processor( $rendered_block );
			$panels    = array();
			while ( $processor->next_tag( array( 'class_name' => 'wp-block-tab-panel' ) ) ) {
				$panels[] = $processor->get_attribute( 'id' );
				$ids[]    = $processor->get_attribute( 'id' );
			}

			$this->assertSame( $panels, $controls, "Render $index's buttons should control its own panels." );
			$this->assertCount( 2, $panels, "Render $index should have two panels." );

			if ( 0 === $index ) {
				$this->assertSame( 'rendered-twice', $context['tabsId'] ?? '', 'The first render should keep the anchor.' );
				$this->assertSame( 'rendered-twice-tab-1', $panels[0], 'The first render should keep the anchor-based panel IDs.' );
			} else {
				$this->assertStringStartsWith( 'rendered-twice-', $context['tabsId'] ?? '', 'A later render should get a suffixed ID.' );
				$this->assertNotSame( 'rendered-twice', $context['tabsId'] ?? '', 'A later render should not reuse the anchor.' );
			}
		}

		$this->assertSame( $ids, array_unique( $ids ), 'No tab or panel ID should appear in both renders.' );
	}

	/**
	 * Reads the instance number out of the `tabsId` a rendered tabs block was given.
	 *
	 * @param string $rendered_block Rendered tabs block.
	 *
	 * @return int Tabs instance number.
	 */
	private function get_tabs_number( string $rendered_block ): int {
		$processor = new WP_HTML_Tag_Processor( $rendered_block );
		$processor->next_tag( array( 'class_name' => 'wp-block-tabs' ) );

		$context = json_decode( (string) $processor->get_attribute( 'data-wp-context' ), true );
		$tabs_id = $context['tabsId'] ?? '';
		$this->assertStringStartsWith( 'tabs_', $tabs_id );

		return (int) substr( $tabs_id, strlen( 'tabs_' ) );
	}

	/**
	 * The tab list travels in data-wp-context so a fragment from another
	 * request carries its own list.
	 *
	 * @covers ::block_core_tabs_provide_context
	 * @covers ::block_core_tabs_render_block_callback
	 * @covers ::block_core_tab_list_render_callback
	 * @covers ::block_core_tab_panel_render
	 */
	public function test_should_include_tabs_list_in_data_wp_context(): void {
		$rendered_block = do_blocks( $this->get_tabs_block_markup() );
		$context        = $this->get_tabs_context( $rendered_block );
		$tabs_id        = $context['tabsId'] ?? '';

		$this->assertStringStartsWith( 'tabs_', $tabs_id );
		$this->assertSame( 0, $context['activeTabIndex'] ?? null );
		$this->assertSame(
			array( "{$tabs_id}-tab-1", "{$tabs_id}-tab-2" ),
			$context['tabsList'] ?? null,
			'A fragment should carry its own tab list in data-wp-context.'
		);

		$ids = $this->get_rendered_tab_ids( $rendered_block );
		$this->assertSame( array( "tab__{$tabs_id}-tab-1", "tab__{$tabs_id}-tab-2" ), $ids['buttons'] );
		$this->assertSame( array( "{$tabs_id}-tab-1", "{$tabs_id}-tab-2" ), $ids['panels'] );
	}

	/**
	 * The list is JSON-encoded into data-wp-context, so IDs must stay raw.
	 * Escaping them earlier would put `&amp;` into deep links.
	 *
	 * @covers ::block_core_tabs_generate_tabs_list
	 * @covers ::block_core_tabs_render_block_callback
	 */
	public function test_should_not_double_escape_tab_ids(): void {
		$rendered_block = do_blocks( $this->get_tabs_block_markup( 'faq&more' ) );
		$context        = $this->get_tabs_context( $rendered_block );

		$this->assertSame( 'faq&more', $context['tabsId'] ?? null );
		$this->assertSame(
			array( 'faq&more-tab-1', 'faq&more-tab-2' ),
			$context['tabsList'] ?? null
		);

		$ids = $this->get_rendered_tab_ids( $rendered_block );
		$this->assertSame(
			array( 'faq&more-tab-1', 'faq&more-tab-2' ),
			$ids['panels']
		);
	}

	/**
	 * Generated IDs are derived from the post ID and a within-post index, so a
	 * block rendered in a separate request cannot claim another post's ID.
	 *
	 * @covers ::block_core_tabs_provide_context
	 * @covers ::block_core_tabs_render_block_callback
	 */
	public function test_should_generate_distinct_ids_for_different_posts(): void {
		$original_post  = $GLOBALS['post'] ?? null;
		$first_post_id  = self::factory()->post->create();
		$second_post_id = self::factory()->post->create();

		$GLOBALS['post'] = get_post( $first_post_id );
		$first_block     = do_blocks( $this->get_tabs_block_markup() );
		$GLOBALS['post'] = get_post( $second_post_id );
		$second_block    = do_blocks( $this->get_tabs_block_markup() );

		$GLOBALS['post'] = $original_post;

		$first_context  = $this->get_tabs_context( $first_block );
		$second_context = $this->get_tabs_context( $second_block );
		$first_id       = $first_context['tabsId'] ?? '';
		$second_id      = $second_context['tabsId'] ?? '';

		$this->assertSame( "tabs_{$first_post_id}_1", $first_id );
		$this->assertSame( "tabs_{$second_post_id}_1", $second_id );
		$this->assertNotSame( $first_id, $second_id );

		$first_ids  = $this->get_rendered_tab_ids( $first_block );
		$second_ids = $this->get_rendered_tab_ids( $second_block );
		$this->assertSame( array(), array_intersect( $first_ids['buttons'], $second_ids['buttons'] ) );
		$this->assertSame( array(), array_intersect( $first_ids['panels'], $second_ids['panels'] ) );
	}

	/**
	 * Authored anchors stay usable as deep links, while later copies get a
	 * suffix so their buttons and panels do not point at the first copy.
	 *
	 * @covers ::block_core_tabs_provide_context
	 * @covers ::block_core_tabs_render_block_callback
	 * @covers ::block_core_tab_list_render_callback
	 * @covers ::block_core_tab_panel_render
	 */
	public function test_should_preserve_anchor_and_disambiguate_duplicate_renders(): void {
		$original_post   = $GLOBALS['post'] ?? null;
		$post_id         = self::factory()->post->create();
		$GLOBALS['post'] = get_post( $post_id );

		$markup       = $this->get_tabs_block_markup( 'faq' );
		$first_block  = do_blocks( $markup );
		$second_block = do_blocks( $markup );

		$GLOBALS['post'] = $original_post;

		$first_context  = $this->get_tabs_context( $first_block );
		$second_context = $this->get_tabs_context( $second_block );
		$first_id       = $first_context['tabsId'] ?? '';
		$second_id      = $second_context['tabsId'] ?? '';

		$this->assertSame( 'faq', $first_id, 'The authored anchor is preserved for deep links.' );
		$this->assertSame( 'faq-1', $second_id );
		$this->assertSame( array( 'faq-tab-1', 'faq-tab-2' ), $first_context['tabsList'] ?? null );
		$this->assertSame( array( 'faq-1-tab-1', 'faq-1-tab-2' ), $second_context['tabsList'] ?? null );

		$first_ids  = $this->get_rendered_tab_ids( $first_block );
		$second_ids = $this->get_rendered_tab_ids( $second_block );
		$this->assertSame( array( 'tab__faq-tab-1', 'tab__faq-tab-2' ), $first_ids['buttons'] );
		$this->assertSame( array( 'faq-tab-1', 'faq-tab-2' ), $first_ids['panels'] );
		$this->assertSame( array( 'tab__faq-1-tab-1', 'tab__faq-1-tab-2' ), $second_ids['buttons'] );
		$this->assertSame( array( 'faq-1-tab-1', 'faq-1-tab-2' ), $second_ids['panels'] );
	}

	/**
	 * Returns the block markup used by the ID and context tests.
	 *
	 * @param string $anchor Optional HTML anchor for the tabs block.
	 *
	 * @return string Block markup.
	 */
	private function get_tabs_block_markup( string $anchor = '' ): string {
		$attributes = '' === $anchor ? '' : ' {"anchor":"' . $anchor . '"}';

		return <<<BLOCK_CONTENT
			<!-- wp:tabs{$attributes} -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;
	}

	/**
	 * Reads data-wp-context from the tabs wrapper.
	 *
	 * @param string $rendered_block Rendered tabs block.
	 *
	 * @return array Tabs context.
	 */
	private function get_tabs_context( string $rendered_block ): array {
		$processor = new WP_HTML_Tag_Processor( $rendered_block );
		$this->assertTrue( $processor->next_tag( array( 'class_name' => 'wp-block-tabs' ) ) );

		$context = json_decode( (string) $processor->get_attribute( 'data-wp-context' ), true );
		$this->assertIsArray( $context );

		return $context;
	}

	/**
	 * Collects button and panel IDs in document order.
	 *
	 * @param string $rendered_block Rendered tabs block.
	 *
	 * @return array Button and panel ID lists.
	 */
	private function get_rendered_tab_ids( string $rendered_block ): array {
		$processor = new WP_HTML_Tag_Processor( $rendered_block );
		$buttons   = array();

		while ( $processor->next_tag( 'button' ) ) {
			$buttons[] = (string) $processor->get_attribute( 'id' );
		}

		$panel_processor = new WP_HTML_Tag_Processor( $rendered_block );
		$panels          = array();
		while ( $panel_processor->next_tag( array( 'class_name' => 'wp-block-tab-panel' ) ) ) {
			$panels[] = (string) $panel_processor->get_attribute( 'id' );
		}

		return array(
			'buttons' => $buttons,
			'panels'  => $panels,
		);
	}

	/**
	 * An inactive panel is hidden with `until-found` rather than outright, so
	 * that the browser's find-in-page can still reach its content. Which panel
	 * is hidden is left to the client, so a visitor without JavaScript is given
	 * the content of every panel rather than none of it.
	 *
	 * @covers ::block_core_tab_panel_render
	 */
	public function test_should_leave_hiding_tab_panels_to_the_client(): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$processor = new WP_HTML_Tag_Processor( do_blocks( $tabs_block ) );
		$panels    = array();

		while ( $processor->next_tag( array( 'class_name' => 'wp-block-tab-panel' ) ) ) {
			$panels[] = array(
				'hidden'           => $processor->get_attribute( 'hidden' ),
				'hidden_binding'   => $processor->get_attribute( 'data-wp-bind--hidden' ),
				'tabindex_binding' => $processor->get_attribute( 'data-wp-bind--tabindex' ),
				'beforematch'      => $processor->get_attribute( 'data-wp-on--beforematch' ),
			);
		}

		$this->assertCount( 2, $panels, 'Both tab panels should be rendered.' );

		foreach ( $panels as $index => $panel ) {
			$this->assertNull(
				$panel['hidden'],
				"Panel $index should not be hidden before the block hydrates."
			);
			$this->assertSame(
				'state.isHidden',
				$panel['hidden_binding'],
				"Panel $index should be hidden by the client when its tab is inactive."
			);
			$this->assertSame(
				'state.tabIndexAttribute',
				$panel['tabindex_binding'],
				"Panel $index should leave the tab sequence while it is hidden."
			);
			$this->assertSame(
				'actions.handleBeforeMatch',
				$panel['beforematch'],
				"Panel $index should activate its tab when the browser reveals it."
			);
		}
	}

	/**
	 * A default tab index past the last tab, for example one left behind when
	 * the default tab was removed, falls back to the first tab so that a panel
	 * is still shown.
	 *
	 * @covers ::block_core_tabs_render_block_callback
	 *
	 * @dataProvider data_default_tab_index
	 *
	 * @param int $saved_index    Default tab index saved in the block.
	 * @param int $expected_index Default tab index passed to the front end.
	 */
	public function test_should_fall_back_to_first_tab_when_default_tab_index_is_out_of_range( int $saved_index, int $expected_index ): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs {"activeTabIndex":%d} -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel {"label":"Description"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel {"label":"Reviews"} -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$processor = new WP_HTML_Tag_Processor( do_blocks( sprintf( $tabs_block, $saved_index ) ) );
		$processor->next_tag( array( 'class_name' => 'wp-block-tabs' ) );

		$context = json_decode( (string) $processor->get_attribute( 'data-wp-context' ), true );
		$this->assertSame( $expected_index, $context['activeTabIndex'] ?? null );
	}

	/**
	 * Data provider.
	 *
	 * @return array
	 */
	public function data_default_tab_index(): array {
		return array(
			'existing default tab'          => array(
				'saved_index'    => 1,
				'expected_index' => 1,
			),
			'default tab past the last tab' => array(
				'saved_index'    => 2,
				'expected_index' => 0,
			),
		);
	}
}
