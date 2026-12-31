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

		$first_number  = $this->get_tabs_number( $first_block );
		$second_number = $this->get_tabs_number( $second_block );
		$third_number  = $this->get_tabs_number( $third_block );

		/*
		 * Rendering a tabs block advances the `tabs_` counter by a fixed amount,
		 * so the unrelated ID must leave the gap between two blocks unchanged.
		 */
		$this->assertSame(
			$second_number - $first_number,
			$third_number - $second_number,
			'The unrelated ID should not have advanced the tabs counter.'
		);

		$processor = new WP_HTML_Tag_Processor( $first_block . $second_block . $third_block );

		foreach ( array( $first_number, $second_number, $third_number ) as $number ) {
			foreach ( array( 1, 2 ) as $tab_number ) {
				$tab_id = "tabs_{$number}-tab-{$tab_number}";

				$processor->next_tag( array( 'tag_name' => 'button' ) );
				$this->assertSame( "tab__{$tab_id}", $processor->get_attribute( 'id' ) );
				$this->assertSame( $tab_id, $processor->get_attribute( 'aria-controls' ) );
			}

			foreach ( array( 1, 2 ) as $tab_number ) {
				$tab_id = "tabs_{$number}-tab-{$tab_number}";

				$processor->next_tag( array( 'class_name' => 'wp-block-tab-panel' ) );
				$this->assertSame( $tab_id, $processor->get_attribute( 'id' ) );
				$this->assertSame( "tab__{$tab_id}", $processor->get_attribute( 'aria-labelledby' ) );
			}
		}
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
				$this->assertStringStartsWith( 'rendered-twice__', $context['tabsId'] ?? '', 'A later render should be prefixed with the anchor.' );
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
	 * The default tab is the first tab panel marked with `isDefault`. Content
	 * saved before that attribute existed falls back to the tabs block's
	 * `activeTabIndex`, and anything that doesn't point to an existing tab falls
	 * back to the first tab, so that a panel is still shown.
	 *
	 * @covers ::block_core_tabs_render_block_callback
	 * @covers ::block_core_tabs_get_default_tab_index
	 *
	 * @dataProvider data_default_tab_index
	 *
	 * @param array $tabs_attrs     Attributes of the tabs block.
	 * @param array $is_default     `isDefault` of each tab panel, or null when it isn't set.
	 * @param int   $expected_index Default tab index passed to the front end.
	 */
	public function test_should_pass_the_default_tab_index_to_the_front_end( array $tabs_attrs, array $is_default, int $expected_index ): void {
		$tabs_block = <<<'BLOCK_CONTENT'
			<!-- wp:tabs %s -->
			<div class="wp-block-tabs"><!-- wp:tab-list -->
			<div role="tablist" class="wp-block-tab-list"><button type="button" role="tab">Description</button><button type="button" role="tab">Reviews</button><button type="button" role="tab">Shipping</button></div>
			<!-- /wp:tab-list -->

			<!-- wp:tab-panels -->
			<div class="wp-block-tab-panels"><!-- wp:tab-panel %s -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel %s -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel -->

			<!-- wp:tab-panel %s -->
			<section role="tabpanel" tabindex="0" class="wp-block-tab-panel"></section>
			<!-- /wp:tab-panel --></div>
			<!-- /wp:tab-panels --></div>
			<!-- /wp:tabs -->
		BLOCK_CONTENT;

		$labels      = array( 'Description', 'Reviews', 'Shipping' );
		$panel_attrs = array_map(
			static function ( $label, $is_default ) {
				$attrs = array( 'label' => $label );
				if ( null !== $is_default ) {
					$attrs['isDefault'] = $is_default;
				}
				return wp_json_encode( $attrs );
			},
			$labels,
			$is_default
		);
		$tabs_json   = $tabs_attrs ? wp_json_encode( $tabs_attrs ) : '';

		$processor = new WP_HTML_Tag_Processor( do_blocks( sprintf( $tabs_block, $tabs_json, ...$panel_attrs ) ) );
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
			'no default tab'                      => array(
				'tabs_attrs'     => array(),
				'is_default'     => array( null, null, null ),
				'expected_index' => 0,
			),
			'default tab panel'                   => array(
				'tabs_attrs'     => array(),
				'is_default'     => array( null, null, true ),
				'expected_index' => 2,
			),
			'first of two default tab panels'     => array(
				'tabs_attrs'     => array(),
				'is_default'     => array( null, true, true ),
				'expected_index' => 1,
			),
			'non-boolean isDefault'               => array(
				'tabs_attrs'     => array(),
				'is_default'     => array( null, 'true', null ),
				'expected_index' => 0,
			),
			'default tab panel over legacy index' => array(
				'tabs_attrs'     => array( 'activeTabIndex' => 1 ),
				'is_default'     => array( null, null, true ),
				'expected_index' => 2,
			),
			'legacy index'                        => array(
				'tabs_attrs'     => array( 'activeTabIndex' => 1 ),
				'is_default'     => array( null, null, null ),
				'expected_index' => 1,
			),
			'legacy index past the last tab'      => array(
				'tabs_attrs'     => array( 'activeTabIndex' => 3 ),
				'is_default'     => array( null, null, null ),
				'expected_index' => 0,
			),
			'non-integer legacy index'            => array(
				'tabs_attrs'     => array( 'activeTabIndex' => '1' ),
				'is_default'     => array( null, null, null ),
				'expected_index' => 0,
			),
		);
	}
}
