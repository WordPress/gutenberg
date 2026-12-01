<?php
/**
 * Heading level rendering tests for blocks that build a tag from `level`.
 *
 * @package WordPress
 * @subpackage Blocks
 */

/**
 * Tests that the Post Title, Site Title, Site Tagline, Term Name and Query
 * Title blocks always render a valid tag, whatever the stored `level` is.
 *
 * @group blocks
 */
class Tests_Blocks_RenderHeadingLevel extends WP_UnitTestCase {
	/**
	 * @var int
	 */
	protected static $post_id;

	/**
	 * @var WP_Term
	 */
	protected static $term;

	public static function wpSetUpBeforeClass() {
		self::$post_id = self::factory()->post->create( array( 'post_title' => 'Heading level test' ) );
		self::$term    = self::factory()->term->create_and_get( array( 'taxonomy' => 'category' ) );
	}

	public static function wpTearDownAfterClass() {
		wp_delete_post( self::$post_id, true );
		wp_delete_term( self::$term->term_id, 'category' );
	}

	public function set_up() {
		parent::set_up();
		update_option( 'blogname', 'Heading level test site' );
		update_option( 'blogdescription', 'Heading level test tagline' );
	}

	/**
	 * Renders a block through the block registry, as the front end does.
	 *
	 * @param string $name       Block name.
	 * @param array  $attributes Block attributes.
	 * @param array  $context    Block context.
	 * @return string Rendered markup.
	 */
	private function render( $name, $attributes, $context = array() ) {
		$block = new WP_Block(
			array(
				'blockName'    => $name,
				'attrs'        => $attributes,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			$context
		);
		return $block->render();
	}

	/**
	 * Returns the name of the first tag in the markup.
	 *
	 * @param string $html Markup.
	 * @return string|null Tag name, or null if there is no tag.
	 */
	private function first_tag( $html ) {
		return 1 === preg_match( '/^<([^\s>]+)/', trim( $html ), $matches ) ? $matches[1] : null;
	}

	/**
	 * Returns the blocks to test: name, attributes, context, and the tag each
	 * block falls back to for an invalid level (its default).
	 *
	 * @return array[] Block key => array( name, attributes, context, default tag ).
	 */
	private function blocks() {
		return array(
			'post-title'   => array( 'core/post-title', array(), array( 'postId' => self::$post_id ), 'h2' ),
			'site-title'   => array( 'core/site-title', array(), array(), 'h1' ),
			'site-tagline' => array( 'core/site-tagline', array(), array(), 'p' ),
			'term-name'    => array(
				'core/term-name',
				array(),
				array(
					'termId'   => self::$term->term_id,
					'taxonomy' => 'category',
				),
				'p',
			),
			'query-title'  => array(
				'core/query-title',
				array( 'type' => 'post-type' ),
				array( 'query' => array( 'postType' => 'post' ) ),
				'h1',
			),
		);
	}

	/**
	 * A valid level renders the matching tag. An invalid level renders the
	 * block's default tag and never an invalid one such as <h7>.
	 *
	 * @covers ::render_block_core_post_title
	 * @covers ::render_block_core_site_title
	 * @covers ::render_block_core_site_tagline
	 * @covers ::render_block_core_term_name
	 * @covers ::render_block_core_query_title
	 *
	 * @dataProvider data_level
	 *
	 * @param string      $key      Block key, as returned by blocks().
	 * @param mixed       $level    Stored `level` attribute.
	 * @param string|null $expected Expected tag name, or null for the block's default tag.
	 */
	public function test_level( $key, $level, $expected ) {
		$this->go_to( get_permalink( self::$post_id ) );

		list( $name, $attributes, $context, $default ) = $this->blocks()[ $key ];
		$attributes['level']                           = $level;

		$this->assertSame(
			$expected ?? $default,
			$this->first_tag( $this->render( $name, $attributes, $context ) )
		);
	}

	public function data_level() {
		$levels = array(
			'level 1'     => array( 1, 'h1' ),
			'level 6'     => array( 6, 'h6' ),
			'whole float' => array( 3.0, 'h3' ),
			'zero'        => array( 0, 'p' ),
			'zero float'  => array( 0.0, 'p' ),
			'level 7'     => array( 7, null ),
			'level 99'    => array( 99, null ),
			'negative'    => array( -3, null ),
			'fraction'    => array( 3.5, null ),
		);

		$data = array();
		foreach ( array( 'post-title', 'site-title', 'site-tagline', 'term-name', 'query-title' ) as $key ) {
			foreach ( $levels as $label => $level ) {
				$data[ "$key: $label" ] = array( $key, $level[0], $level[1] );
			}
		}
		return $data;
	}
}
