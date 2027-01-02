<?php
/**
 * Gutenberg_Block_Bindings_Inner_Blocks class
 *
 * @package gutenberg
 */

/**
 * Tracks the bound blocks whose supplied inner blocks are rendering.
 *
 * Core tracks this state in WP_Block::render().
 *
 * @since 7.3.0
 * @access private
 */
class Gutenberg_Block_Bindings_Inner_Blocks {

	/**
	 * The bound blocks whose supplied inner blocks are rendering, outermost
	 * first, with their source calls and their own inner blocks.
	 *
	 * @since 7.3.0
	 * @var list<array{bound_block: WP_Block, source_name: string, source_args: array<mixed>, source_call: array<mixed>, start_count: int, nested_renders: int, fiber: mixed, own_inner_blocks: array{parsed_block: array<mixed>, inner_blocks: WP_Block_List|array{}, inner_content: array<mixed>, inner_html: string}|null}>
	 */
	public static $rendering = array();

	/**
	 * How many bound blocks got inner blocks inside the outermost one.
	 *
	 * @since 7.3.0
	 * @var int
	 */
	public static $budget_spent = 0;

	/**
	 * How many source calls have started.
	 *
	 * @since 7.3.0
	 * @var int
	 */
	public static $start_count = 0;
}
