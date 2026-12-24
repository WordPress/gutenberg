<?php
/**
 * Tests for Block Bindings integration with block rendering.
 *
 * @package gutenberg
 */
class Tests_Block_Bindings extends WP_UnitTestCase {

	const SOURCE_NAME  = 'test/source';
	const SOURCE_LABEL = array(
		'label' => 'Test source',
	);

	/**
	 * Sets up shared fixtures.
	 */
	public static function wpSetUpBeforeClass() {
		register_block_type(
			'test/block',
			array(
				'attributes'      => array(
					'myAttribute' => array(
						'type' => 'string',
					),
				),
				'render_callback' => function ( $attributes ) {
					if ( isset( $attributes['myAttribute'] ) ) {
						return '<p>' . esc_html( $attributes['myAttribute'] ) . '</p>';
					}
				},
			)
		);
	}

	/**
	 * Sets up the test fixture.
	 */
	public function set_up() {
		parent::set_up();

		add_filter(
			'block_bindings_supported_attributes_test/block',
			function ( $supported_attributes ) {
				$supported_attributes[] = 'myAttribute';
				return $supported_attributes;
			}
		);

		add_filter(
			'block_bindings_supported_attributes_core/image',
			function ( $supported_attributes ) {
				$supported_attributes[] = 'caption';
				return $supported_attributes;
			}
		);
	}

	/**
	 * Tear down after each test.
	 */
	public function tear_down() {
		foreach ( get_all_registered_block_bindings_sources() as $source_name => $source_properties ) {
			if ( str_starts_with( $source_name, 'test/' ) ) {
				unregister_block_bindings_source( $source_name );
			}
		}

		parent::tear_down();
	}

	/**
	 * Tear down after class.
	 */
	public static function wpTearDownAfterClass() {
		unregister_block_type( 'test/block' );
	}

	public function data_update_block_with_value_from_source() {
		return array(
			'paragraph block' => array(
				'content',
				<<<HTML
<!-- wp:paragraph -->
<p>This should not appear</p>
<!-- /wp:paragraph -->
HTML
				,
				'<p class="wp-block-paragraph">test source value</p>',
			),
			'button block'    => array(
				'text',
				<<<HTML
<!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">This should not appear</a></div>
<!-- /wp:button -->
HTML
				,
				'<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">test source value</a></div>',
			),
			'test block'      => array(
				'myAttribute',
				<<<HTML
<!-- wp:test/block -->
<p>This should not appear</p>
<!-- /wp:test/block -->
HTML
				,
				'<p>test source value</p>',
			),
		);
	}

	/**
	 * Test if the block content is updated with the value returned by the source.
	 *
	 * @covers ::register_block_bindings_source
	 *
	 * @dataProvider data_update_block_with_value_from_source
	 */
	public function test_update_block_with_value_from_source( $bound_attribute, $block_content, $expected_result ) {
		$get_value_callback = function () {
			return 'test source value';
		};

		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
			)
		);

		$parsed_blocks = parse_blocks( $block_content );

		$parsed_blocks[0]['attrs']['metadata'] = array(
			'bindings' => array(
				$bound_attribute => array(
					'source' => self::SOURCE_NAME,
				),
			),
		);

		$block  = new WP_Block( $parsed_blocks[0] );
		$result = $block->render();

		$this->assertSame(
			'test source value',
			$block->attributes[ $bound_attribute ],
			"The '{$bound_attribute}' attribute should be updated with the value returned by the source."
		);
		$this->assertSame(
			$expected_result,
			trim( $result ),
			'The block content should be updated with the value returned by the source.'
		);
	}

	public function data_different_get_value_callbacks() {
		return array(
			'pass arguments to source' => array(
				function ( $source_args, $block_instance, $attribute_name ) {
					$value = $source_args['key'];
					return "The attribute name is '$attribute_name' and its binding has argument 'key' with value '$value'.";
				},
				"<p class=\"wp-block-paragraph\">The attribute name is 'content' and its binding has argument 'key' with value 'test'.</p>",
			),
			'symbols and numbers should be rendered correctly' => array(
				function () {
					return '$12.50';
				},
				'<p class="wp-block-paragraph">$12.50</p>',
			),
		);
	}

	/**
	 * Test passing arguments to the source.
	 *
	 * @covers ::register_block_bindings_source
	 *
	 * @dataProvider data_different_get_value_callbacks
	 */
	public function test_different_get_value_callbacks( $get_value_callback, $expected ) {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
			)
		);

		$block_content = <<<HTML
<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"test/source", "args": {"key": "test"}}}}} -->
<p>This should not appear</p>
<!-- /wp:paragraph -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertSame(
			$expected,
			trim( $result ),
			'The block content should be updated with the value returned by the source.'
		);
	}

	/**
	 * Tests that unsafe HTML returned by the source is sanitized.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_unsafe_html_from_source_is_sanitized() {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function () {
					return '<script>alert("Unsafe HTML")</script>';
				},
			)
		);

		$block_content = <<<HTML
<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<p>This should not appear</p>
<!-- /wp:paragraph -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$processor = new WP_HTML_Tag_Processor( $result );
		$this->assertFalse( $processor->next_tag( 'SCRIPT' ), 'The SCRIPT element should be removed.' );
	}

	/**
	 * Tests passing `uses_context` as argument to the source.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_passing_uses_context_to_source() {
		$get_value_callback = function ( $source_args, $block_instance ) {
			$this->assertArrayNotHasKey(
				'forbiddenSourceContext',
				$block_instance->context,
				"Only context that was made available through the source's uses_context property should be accessible."
			);
			$value = $block_instance->context['sourceContext'];
			return "Value: $value";
		};

		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
				'uses_context'       => array( 'sourceContext' ),
			)
		);

		$block_content = <<<HTML
<!-- wp:test/block {"metadata":{"bindings":{"myAttribute":{"source":"test/source", "args": {"key": "test"}}}}} -->
<p>This should not appear</p>
<!-- /wp:test/block -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block(
			$parsed_blocks[0],
			array(
				'sourceContext'          => 'source context value',
				'forbiddenSourceContext' => 'forbidden donut',
			)
		);
		$result        = $block->render();

		$this->assertSame(
			'Value: source context value',
			$block->attributes['myAttribute'],
			"The 'myAttribute' should be updated with the value of the source context."
		);
		$this->assertSame(
			'<p>Value: source context value</p>',
			trim( $result ),
			'The block content should be updated with the value of the source context.'
		);
	}

	/**
	 * Tests if the block content is updated with the value returned by the source
	 * for the Image block in the placeholder state.
	 *
	 * Furthermore tests if the caption attribute, for which support is added via the
	 * `block_bindings_supported_attributes_core/image` filter, is correctly processed.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_update_block_with_value_from_source_image_placeholder() {
		$get_value_callback = function ( $source_args, $block_instance, $attribute_name ) {
			if ( 'url' === $attribute_name ) {
				return 'https://example.com/image.jpg';
			}
			if ( 'caption' === $attribute_name ) {
				return 'Example Image';
			}
		};

		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
			)
		);

		$block_content = <<<HTML
<!-- wp:image {"metadata":{"bindings":{"url":{"source":"test/source"},"caption":{"source":"test/source"}}}} -->
<figure class="wp-block-image"><img alt=""/><figcaption class="wp-element-caption"></figcaption></figure>
<!-- /wp:image -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertSame(
			'https://example.com/image.jpg',
			$block->attributes['url'],
			"The 'url' attribute should be updated with the value returned by the source."
		);
		$this->assertSame(
			'Example Image',
			$block->attributes['caption'],
			"The 'caption' attribute should be updated with the value returned by the source."
		);
		$this->assertSame(
			'<figure class="wp-block-image"><img src="https://example.com/image.jpg" alt=""/><figcaption class="wp-element-caption">Example Image</figcaption></figure>',
			trim( $result ),
			'The block content should be updated with the value returned by the source.'
		);
	}

	/**
	 * Tests if the block content is updated with the value returned by the source
	 * for the Media & Text block, whose supported attributes are added via the
	 * `block_bindings_supported_attributes_core/media-text` filter.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_update_block_with_value_from_source_media_text() {
		$get_value_callback = function ( $source_args, $block_instance, $attribute_name ) {
			if ( 'mediaUrl' === $attribute_name ) {
				return 'https://example.com/updated-image.jpg';
			}
			if ( 'mediaAlt' === $attribute_name ) {
				return 'Updated alt text';
			}
		};

		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
			)
		);

		$this->assertContains(
			'mediaUrl',
			get_block_bindings_supported_attributes( 'core/media-text' ),
			'The mediaUrl attribute should be supported for block bindings.'
		);
		$this->assertContains(
			'mediaAlt',
			get_block_bindings_supported_attributes( 'core/media-text' ),
			'The mediaAlt attribute should be supported for block bindings.'
		);
		$this->assertContains(
			'mediaId',
			get_block_bindings_supported_attributes( 'core/media-text' ),
			'The mediaId attribute should be supported for block bindings.'
		);

		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"mediaUrl":{"source":"test/source"},"mediaAlt":{"source":"test/source"}}},"mediaId":11,"mediaType":"image","mediaUrl":"https://example.com/original.jpg"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"><img class="wp-image-11 size-full" src="https://example.com/original.jpg" alt="original alt"/></figure><div class="wp-block-media-text__content"><p></p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertSame(
			'https://example.com/updated-image.jpg',
			$block->attributes['mediaUrl'],
			"The 'mediaUrl' attribute should be updated with the value returned by the source."
		);
		$this->assertSame(
			'Updated alt text',
			$block->attributes['mediaAlt'],
			"The 'mediaAlt' attribute should be updated with the value returned by the source."
		);
		$this->assertStringContainsString(
			'<img class="wp-image-11 size-full" src="https://example.com/updated-image.jpg" alt="Updated alt text"/>',
			$result,
			'The block content should be updated with the value returned by the source.'
		);
	}

	public function data_update_block_with_value_from_source_media_text_empty_figure() {
		return array(
			'media on the left'  => array(
				'left',
				'<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div>',
			),
			'media on the right' => array(
				'right',
				'<div class="wp-block-media-text has-media-on-the-right is-stacked-on-mobile"><div class="wp-block-media-text__content"><p></p></div><figure class="wp-block-media-text__media"></figure></div>',
			),
		);
	}

	/**
	 * Tests that a Media & Text block saved without media renders the image
	 * bound via block bindings, for both media positions.
	 *
	 * @covers ::register_block_bindings_source
	 *
	 * @dataProvider data_update_block_with_value_from_source_media_text_empty_figure
	 */
	public function test_update_block_with_value_from_source_media_text_empty_figure( $media_position, $block_markup ) {
		$get_value_callback = function ( $source_args, $block_instance, $attribute_name ) {
			if ( 'mediaUrl' === $attribute_name ) {
				return 'https://example.com/updated-image.jpg';
			}
			if ( 'mediaAlt' === $attribute_name ) {
				return 'Updated alt text';
			}
		};

		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => $get_value_callback,
			)
		);

		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"mediaUrl":{"source":"test/source"},"mediaAlt":{"source":"test/source"}}},"mediaPosition":"{$media_position}"} -->
{$block_markup}
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertStringContainsString(
			'<img src="https://example.com/updated-image.jpg" alt="Updated alt text" />',
			$result,
			'The block should render the bound image in an empty media figure.'
		);
		$this->assertStringNotContainsString(
			'id="wp-block-media-text__media-',
			$result,
			'The temporary figure id used to insert the media should be removed.'
		);
	}

	/**
	 * Tests that a Media & Text block saved without media renders the bound
	 * image in its media figure, not in an image in the content column.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_update_block_with_value_from_source_media_text_empty_figure_with_image_in_content() {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function ( $source_args, $block_instance, $attribute_name ) {
					if ( 'mediaUrl' === $attribute_name ) {
						return 'https://example.com/updated-image.jpg';
					}
				},
			)
		);

		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"mediaUrl":{"source":"test/source"}}}} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><!-- wp:image -->
<figure class="wp-block-image"><img src="https://example.com/content-image.jpg" alt="Content image"/></figure>
<!-- /wp:image --></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertMatchesRegularExpression(
			'#<figure\s+class="wp-block-media-text__media"\s*><img src="https://example.com/updated-image.jpg" alt="" /></figure>#',
			$result,
			'The bound image should be rendered in the media figure.'
		);
		$this->assertStringContainsString(
			'<img src="https://example.com/content-image.jpg" alt="Content image"/>',
			$result,
			'The image in the content column should not be changed.'
		);
	}

	/**
	 * Tests that dollar signs in bound values are rendered as they are when the
	 * media is inserted into an empty figure.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_update_block_with_value_from_source_media_text_empty_figure_with_dollar_sign() {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function ( $source_args, $block_instance, $attribute_name ) {
					if ( 'mediaUrl' === $attribute_name ) {
						return 'https://example.com/$1-image.jpg';
					}
					if ( 'mediaAlt' === $attribute_name ) {
						return 'Sale: $0 off, $1.99 each';
					}
				},
			)
		);

		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"mediaUrl":{"source":"test/source"},"mediaAlt":{"source":"test/source"}}}} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"></figure><div class="wp-block-media-text__content"><p></p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		$this->assertStringContainsString(
			'<img src="https://example.com/$1-image.jpg" alt="Sale: $0 off, $1.99 each" />',
			$result,
			'Dollar signs in bound values should be rendered as they are.'
		);
	}

	public function data_media_text_pattern_overrides_alt() {
		return array(
			'no override'                   => array(
				array(),
				'<img src="https://example.com/original.jpg" alt="Original alt text"/>',
			),
			'alt override only'             => array(
				array( 'mediaAlt' => 'New alt text' ),
				'<img src="https://example.com/original.jpg" alt="New alt text"/>',
			),
			'image override only'           => array(
				array( 'mediaUrl' => 'https://example.com/new.jpg' ),
				'<img src="https://example.com/new.jpg" alt="Original alt text"/>',
			),
			'image and empty alt override'  => array(
				array(
					'mediaUrl' => 'https://example.com/new.jpg',
					'mediaAlt' => '',
				),
				'<img src="https://example.com/new.jpg" alt=""/>',
			),
			'image and alt override'        => array(
				array(
					'mediaUrl' => 'https://example.com/new.jpg',
					'mediaAlt' => 'New alt text',
				),
				'<img src="https://example.com/new.jpg" alt="New alt text"/>',
			),
			'alt override that is not text' => array(
				array(
					'mediaUrl' => 'https://example.com/new.jpg',
					'mediaAlt' => array( 'New alt text' ),
				),
				'<img src="https://example.com/new.jpg" alt="Original alt text"/>',
			),
		);
	}

	/**
	 * Tests that a Media & Text block with pattern overrides only replaces the
	 * alt text when the instance overrides it.
	 *
	 * @covers ::register_block_bindings_source
	 *
	 * @dataProvider data_media_text_pattern_overrides_alt
	 */
	public function test_media_text_pattern_overrides_alt( $overrides, $expected_image ) {
		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"Hero"}} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"><img src="https://example.com/original.jpg" alt="Original alt text"/></figure><div class="wp-block-media-text__content"><p></p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => array( 'Hero' => $overrides ) ) );
		$result        = $block->render();

		$this->assertStringContainsString(
			$expected_image,
			$result,
			'The alt text should only be replaced when the instance overrides it.'
		);
	}

	/**
	 * Tests that a Media & Text block whose media is removed in a pattern
	 * instance renders an empty media figure.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_media_text_pattern_overrides_removed_media() {
		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"Hero"},"mediaId":11,"mediaType":"image","href":"https://example.com/original.jpg"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"><a href="https://example.com/original.jpg"><img src="https://example.com/original.jpg" alt="Original alt text" class="wp-image-11 size-full"/></a></figure><div class="wp-block-media-text__content"><p>Content</p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$overrides     = array(
			'Hero' => array(
				'mediaAlt'  => '',
				'mediaId'   => '',
				'mediaType' => '',
				'mediaUrl'  => '',
			),
		);
		$block         = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => $overrides ) );
		$result        = $block->render();

		$this->assertMatchesRegularExpression(
			'#<figure\s+class="wp-block-media-text__media"\s*></figure><div class="wp-block-media-text__content"><p>Content</p></div>#',
			$result,
			'The media figure should be empty when the media is removed.'
		);
		$this->assertStringNotContainsString( 'original.jpg', $result, 'The pattern media and its link should not be rendered.' );
		$this->assertStringNotContainsString( 'id="wp-block-media-text__media-', $result, 'The temporary figure id should be removed.' );
	}

	/**
	 * Data provider for media of a different type than the pattern's media.
	 *
	 * @return array[]
	 */
	public function data_media_text_pattern_overrides_media_type() {
		return array(
			'image over a video'  => array(
				'<video controls src="https://example.com/pattern.mp4"></video>',
				'video',
				array(
					'mediaAlt'  => 'Override alt',
					'mediaId'   => 12,
					'mediaType' => 'image',
					'mediaUrl'  => 'https://example.com/override.jpg',
				),
				'<img class="wp-image-12" src="https://example.com/override.jpg" alt="Override alt" />',
			),
			'video over an image' => array(
				'<img src="https://example.com/pattern.jpg" alt="Pattern alt" class="wp-image-11 size-full"/>',
				'image',
				array(
					'mediaAlt'  => '',
					'mediaId'   => 12,
					'mediaType' => 'video',
					'mediaUrl'  => 'https://example.com/override.mp4',
				),
				'<video controls src="https://example.com/override.mp4"></video>',
			),
		);
	}

	/**
	 * Tests that media overridden in a pattern instance renders with the
	 * overridden media type.
	 *
	 * @covers ::register_block_bindings_source
	 *
	 * @dataProvider data_media_text_pattern_overrides_media_type
	 */
	public function test_media_text_pattern_overrides_media_type( $pattern_media, $pattern_media_type, $overrides, $expected_media ) {
		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"Hero"},"mediaId":11,"mediaType":"{$pattern_media_type}"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media">{$pattern_media}</figure><div class="wp-block-media-text__content"><p>Content</p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => array( 'Hero' => $overrides ) ) );
		$result        = $block->render();

		$this->assertMatchesRegularExpression(
			'#<figure\s+class="wp-block-media-text__media"\s*>' . preg_quote( $expected_media, '#' ) . '</figure>#',
			$result,
			'The overridden media should be rendered with its own type.'
		);
		$this->assertStringNotContainsString( 'pattern.', $result, 'The pattern media should not be rendered.' );
	}

	/**
	 * Tests that an image replaced through pattern overrides gets the classes
	 * that let `wp_filter_content_tags()` add its srcset and dimensions.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_media_text_pattern_overrides_image_id() {
		$pattern_image_id   = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$override_image_id  = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		$pattern_image_url  = wp_get_attachment_url( $pattern_image_id );
		$override_image_url = wp_get_attachment_url( $override_image_id );

		$block_content = <<<HTML
<!-- wp:media-text {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"Hero"},"mediaId":{$pattern_image_id},"mediaType":"image"} -->
<div class="wp-block-media-text is-stacked-on-mobile"><figure class="wp-block-media-text__media"><img src="{$pattern_image_url}" alt="" class="wp-image-{$pattern_image_id} size-full"/></figure><div class="wp-block-media-text__content"><p></p></div></div>
<!-- /wp:media-text -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$overrides     = array(
			'Hero' => array(
				'mediaId'  => $override_image_id,
				'mediaUrl' => $override_image_url,
			),
		);
		$block         = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => $overrides ) );
		$result        = wp_filter_content_tags( $block->render() );

		wp_delete_attachment( $pattern_image_id, true );
		wp_delete_attachment( $override_image_id, true );

		$processor = new WP_HTML_Tag_Processor( $result );
		$this->assertTrue( $processor->next_tag( 'img' ), 'The block should render an image.' );
		$this->assertSame( $override_image_url, $processor->get_attribute( 'src' ), 'The image should use the overridden URL.' );
		$this->assertTrue( $processor->has_class( "wp-image-{$override_image_id}" ), 'The image class should use the overridden id.' );
		$this->assertFalse( $processor->has_class( "wp-image-{$pattern_image_id}" ), 'The image class should not keep the pattern id.' );
		$this->assertTrue( $processor->has_class( 'size-full' ), 'The other image classes should be kept.' );
		$this->assertIsString( $processor->get_attribute( 'srcset' ), 'The image should have a srcset.' );
		$this->assertSame( '640', $processor->get_attribute( 'width' ), 'The image should have a width.' );
		$this->assertSame( '480', $processor->get_attribute( 'height' ), 'The image should have a height.' );
	}

	/**
	 * Tests if the Icon block's icon attribute is updated with the value returned by the source.
	 *
	 * @covers ::register_block_bindings_source
	 */
	public function test_update_icon_block_with_value_from_source() {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function () {
					return 'core/arrow-right';
				},
			)
		);

		$block_content = <<<HTML
<!-- wp:icon {"icon":"core/plus","metadata":{"bindings":{"icon":{"source":"test/source"}}}} /-->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$block->render();

		$this->assertSame(
			'core/arrow-right',
			$block->attributes['icon'],
			"The 'icon' attribute should be updated with the value returned by the source."
		);
	}

	/**
	 * Tests if the `__default` attribute is replaced with real attributes for
	 * pattern overrides.
	 *
	 * @covers WP_Block::process_block_bindings
	 */
	public function test_default_binding_for_pattern_overrides() {
		$block_content = <<<HTML
<!-- wp:test/block {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"Test"}} -->
<p>This should not appear</p>
<!-- /wp:test/block -->
HTML;

		$expected_content = 'This is the content value';
		$parsed_blocks    = parse_blocks( $block_content );
		$block            = new WP_Block( $parsed_blocks[0], array( 'pattern/overrides' => array( 'Test' => array( 'myAttribute' => $expected_content ) ) ) );

		$result = $block->render();

		$this->assertSame(
			"<p>$expected_content</p>",
			trim( $result ),
			'The `__default` attribute should be replaced with the real attribute prior to the callback.'
		);

		$expected_bindings_metadata = array(
			'myAttribute' => array( 'source' => 'core/pattern-overrides' ),
		);
		$this->assertSame(
			$expected_bindings_metadata,
			$block->attributes['metadata']['bindings'],
			'The __default binding should be updated with the individual binding attributes in the block metadata.'
		);
	}

	/**
	 * Tests that filter `block_bindings_source_value` is applied.
	 */
	public function test_filter_block_bindings_source_value() {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function () {
					return '';
				},
			)
		);

		$filter_value = function ( $value, $source_name, $source_args, $block_instance, $attribute_name ) {
			if ( self::SOURCE_NAME !== $source_name ) {
				return $value;
			}
			return "Filtered value: {$source_args['test_key']}. Block instance: {$block_instance->name}. Attribute name: {$attribute_name}.";
		};

		add_filter( 'block_bindings_source_value', $filter_value, 10, 5 );

		$block_content = <<<HTML
<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"test/source", "args":{"test_key":"test_arg"}}}}} -->
<p>Default content</p>
<!-- /wp:paragraph -->
HTML;
		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		$result        = $block->render();

		remove_filter( 'block_bindings_source_value', $filter_value );

		$this->assertSame(
			'<p class="wp-block-paragraph">Filtered value: test_arg. Block instance: core/paragraph. Attribute name: content.</p>',
			trim( $result ),
			'The block content should show the filtered value.'
		);
	}

	/**
	 * Renders a list item with a source value bound to its content attribute.
	 *
	 * @param mixed  $source_value  The source value.
	 * @param string $block_content The block content.
	 * @return string Rendered block content.
	 */
	private function render_list_item_with_source_value( $source_value, $block_content ) {
		register_block_bindings_source(
			self::SOURCE_NAME,
			array(
				'label'              => self::SOURCE_LABEL,
				'get_value_callback' => function () use ( $source_value ) {
					return $source_value;
				},
			)
		);

		$parsed_blocks = parse_blocks( $block_content );
		$block         = new WP_Block( $parsed_blocks[0] );
		return trim( $block->render() );
	}

	/**
	 * Tests if list item content is updated with a plain text value returned by the source.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_plain_text_value_from_source() {
		$block_content = <<<HTML
<!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>This should not appear</li>
<!-- /wp:list-item -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'test source value', $block_content );

		$this->assertSame(
			'<li>test source value</li>',
			$result,
			'The list item content should be replaced by the source text.'
		);
	}
	/**
	 * Tests if raw nested list markup is replaced when it is not a list inner block.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_raw_nested_list_markup_without_inner_block_replaces_markup() {
		$block_content = <<<HTML
<!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<ul><li>Raw nested list should be replaced</li></ul></li>
<!-- /wp:list-item -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound text', $block_content );

		$this->assertSame(
			'<li>Bound text</li>',
			$result,
			'Raw nested list markup should be replaced with the rest of the list item content.'
		);
	}

	/**
	 * Tests if source image markup renders after post KSES sanitization.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_source_image_renders_after_kses() {
		$block_content = <<<HTML
<!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>This should not appear</li>
<!-- /wp:list-item -->
HTML;
		$result        = $this->render_list_item_with_source_value(
			'Bound <img class="wp-image-42" src="https://example.com/inline-image.jpg" alt="Inline image" />',
			$block_content
		);

		$this->assertEqualHTML(
			'<li>Bound <img class="wp-image-42" src="https://example.com/inline-image.jpg" alt="Inline image"></li>',
			$result,
			'<body>',
			'The source image should render in the list item content after sanitization.'
		);
	}

	/**
	 * Tests if unsafe source markup is sanitized from list item content.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_unsafe_source_markup_is_sanitized() {
		$block_content = <<<HTML
<!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>This should not appear</li>
<!-- /wp:list-item -->
HTML;
		$result        = $this->render_list_item_with_source_value(
			'Bound <img src="https://example.com/inline-image.jpg" alt="Inline image" onerror="alert(1)" /><script>alert("Unsafe HTML")</script>',
			$block_content
		);

		$this->assertStringNotContainsString(
			'<script',
			$result,
			'Script tags should be stripped from list item source content.'
		);
		$this->assertStringNotContainsString(
			'onerror',
			$result,
			'Event handler attributes should be stripped from list item source content.'
		);

		$processor = new WP_HTML_Tag_Processor( $result );
		$this->assertTrue( $processor->next_tag( 'IMG' ), 'Safe image markup should remain after sanitization.' );
		$this->assertSame( 'https://example.com/inline-image.jpg', $processor->get_attribute( 'src' ), 'The image src should be preserved.' );
		$this->assertSame( 'Inline image', $processor->get_attribute( 'alt' ), 'The image alt should be preserved.' );

		$processor = new WP_HTML_Tag_Processor( $result );
		$this->assertFalse( $processor->next_tag( 'SCRIPT' ), 'The SCRIPT element should be removed.' );
	}

	/**
	 * Tests if original inline images are replaced by bound list item text.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_original_inline_image_is_replaced_by_source_text() {
		$block_content = <<<HTML
<!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Original <img src="https://example.com/original-image.jpg" alt="Original inline image" /> content</li>
<!-- /wp:list-item -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound text', $block_content );

		$this->assertSame(
			'<li>Bound text</li>',
			$result,
			'The original inline image should be replaced with the rest of the list item content.'
		);
		$this->assertStringNotContainsString(
			'original-image.jpg',
			$result,
			'The original inline image source should not remain after binding replacement.'
		);
		$this->assertStringNotContainsString(
			'Original inline image',
			$result,
			'The original inline image alt text should not remain after binding replacement.'
		);
	}

	/**
	 * Tests if list item content updates preserve nested list inner blocks.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_nested_list_preserves_nested_list() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Nested child</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound list item', $block_content );
		$normalized    = preg_replace( '/>\s+</', '><', trim( $result ) );

		$this->assertStringNotContainsString(
			'Default content',
			$result,
			'The original list item content should be replaced by the source value.'
		);
		$this->assertMatchesRegularExpression(
			'#<li>Bound list item\s*<ul class="wp-block-list"><li>Nested child</li></ul></li>#',
			$normalized,
			'The list item should render the source text and preserve nested list inner blocks.'
		);
	}

	/**
	 * Tests if raw list markup before a nested list inner block is replaced with the original content.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_raw_list_markup_before_nested_list_replaces_raw_markup() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<ul><li>Raw list markup should be replaced</li></ul><!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Nested child should remain</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound list item', $block_content );
		$normalized    = preg_replace( '/>\s+</', '><', trim( $result ) );

		$this->assertStringNotContainsString(
			'Raw list markup should be replaced',
			$result,
			'Raw list markup before the nested block should be replaced by the source value.'
		);
		$this->assertMatchesRegularExpression(
			'#<li>Bound list item\s*<ul class="wp-block-list"><li>Nested child should remain</li></ul></li>#',
			$normalized,
			'The list item should preserve only the delimiter-backed nested list inner block.'
		);
	}

	/**
	 * Tests if an empty source value clears the content but preserves nested list inner blocks.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_empty_value_preserves_nested_list() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Nested child</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( '', $block_content );
		$normalized    = preg_replace( '/>\s+</', '><', trim( $result ) );

		$this->assertStringNotContainsString(
			'Default content',
			$result,
			'An empty source value should clear the original list item content.'
		);
		$this->assertMatchesRegularExpression(
			'#<li>\s*<ul class="wp-block-list"><li>Nested child</li></ul></li>#',
			$normalized,
			'An empty source value should still preserve nested list inner blocks.'
		);
	}

	/**
	 * Tests if content updates preserve a nested ordered list inner block.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_nested_ordered_list_preserves_nested_list() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<!-- wp:list {"ordered":true} -->
<ol class="wp-block-list"><!-- wp:list-item -->
<li>Nested ordered child</li>
<!-- /wp:list-item --></ol>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound list item', $block_content );
		$normalized    = preg_replace( '/>\s+</', '><', trim( $result ) );

		$this->assertStringNotContainsString(
			'Default content',
			$result,
			'The original list item content should be replaced by the source value.'
		);
		$this->assertMatchesRegularExpression(
			'#<li>Bound list item\s*<ol class="wp-block-list"><li>Nested ordered child</li></ol></li>#',
			$normalized,
			'The list item should render the source text and preserve the nested ordered list.'
		);
	}

	/**
	 * Tests if content updates preserve multiple levels of nested list inner blocks.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_with_deeply_nested_list_preserves_all_levels() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Level one default<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Level two<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Level three</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound list item', $block_content );

		$this->assertStringNotContainsString(
			'Level one default',
			$result,
			'Only the bound list item content should be replaced.'
		);
		$this->assertStringContainsString(
			'Level two',
			$result,
			'The first nested level should be preserved.'
		);
		$this->assertStringContainsString(
			'Level three',
			$result,
			'The second nested level should be preserved.'
		);
	}

	/**
	 * Tests that a non-list inner block is preserved when the content is bound.
	 *
	 * The list item block only permits `core/list` children through the editor,
	 * but block markup can be authored or pasted with other inner blocks. The
	 * render path detects the first inner block by structure (not by tag name),
	 * so any block type before which the rich text ends must be preserved.
	 *
	 * @covers WP_Block::render
	 */
	public function test_update_list_item_preserves_non_list_inner_block() {
		$block_content = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"content":{"source":"test/source"}}}} -->
<li>Default content<!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Keep this button</a></div>
<!-- /wp:button --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;
		$result        = $this->render_list_item_with_source_value( 'Bound list item', $block_content );

		$this->assertStringNotContainsString(
			'Default content',
			$result,
			'The original list item content should be replaced by the source value.'
		);
		$this->assertStringContainsString(
			'Bound list item',
			$result,
			'The source value should be rendered as the list item content.'
		);
		$this->assertStringContainsString(
			'wp-block-button',
			$result,
			'The nested button inner block should be preserved.'
		);
		$this->assertStringContainsString(
			'Keep this button',
			$result,
			'The nested button inner block content should be preserved.'
		);
	}

	/**
	 * Tests if pattern overrides update list item content without removing nested lists.
	 *
	 * @covers WP_Block::process_block_bindings
	 */
	public function test_default_binding_for_list_item_pattern_overrides() {
		$list_item_name = 'Editable List Item';
		$block_content  = <<<HTML
<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item {"metadata":{"bindings":{"__default":{"source":"core/pattern-overrides"}},"name":"$list_item_name"}} -->
<li>Default content<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Nested child</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></li>
<!-- /wp:list-item --></ul>
<!-- /wp:list -->
HTML;

		$expected_content = 'Pattern <em>override</em>';
		$parsed_blocks    = parse_blocks( $block_content );
		$block            = new WP_Block(
			$parsed_blocks[0],
			array(
				'pattern/overrides' => array(
					$list_item_name => array( 'content' => $expected_content ),
				),
			)
		);

		$result     = $block->render();
		$normalized = preg_replace( '/>\s+</', '><', trim( $result ) );

		$this->assertStringNotContainsString(
			'Default content',
			$result,
			'The original list item content should be replaced by the pattern override.'
		);
		$this->assertStringContainsString(
			'<li>Nested child</li>',
			$normalized,
			'Nested list inner blocks should remain in the rendered output.'
		);
		$this->assertMatchesRegularExpression(
			'#<li>Pattern <em>override</em><ul class="wp-block-list"><li>Nested child</li></ul></li>#',
			$normalized,
			'The list item should render the pattern override before its nested list.'
		);

		$expected_bindings_metadata = array(
			'content' => array( 'source' => 'core/pattern-overrides' ),
		);
		$this->assertSame(
			$expected_bindings_metadata,
			$block->inner_blocks[0]->attributes['metadata']['bindings'],
			'The __default binding should be updated with the list item content binding metadata.'
		);
	}
}
