<?php
/**
 * Tests removing a deleted font family from the global styles of every theme.
 *
 * @package gutenberg
 *
 * @covers ::gutenberg_remove_deleted_font_family_from_global_styles
 * @covers ::gutenberg_remove_font_family_from_global_styles_styles
 */
class Gutenberg_Font_Library_Delete_Font_Family_Test extends WP_UnitTestCase {

	/**
	 * An administrator, who can save unfiltered global styles.
	 *
	 * @var int
	 */
	private static $admin_id;

	public static function wpSetUpBeforeClass( WP_UnitTest_Factory $factory ) {
		self::$admin_id = $factory->user->create( array( 'role' => 'administrator' ) );
	}

	public function set_up() {
		parent::set_up();
		wp_set_current_user( self::$admin_id );
	}

	/**
	 * Returns a custom font family entry as the Font Library saves it.
	 *
	 * @param string $slug Font family slug.
	 * @return array The font family settings.
	 */
	private function font_family( $slug ) {
		return array(
			'name'       => ucwords( str_replace( '-', ' ', $slug ) ),
			'slug'       => $slug,
			'fontFamily' => ucwords( str_replace( '-', ' ', $slug ) ) . ', sans-serif',
			'fontFace'   => array(
				array(
					'fontFamily' => ucwords( str_replace( '-', ' ', $slug ) ),
					'fontStyle'  => 'normal',
					'fontWeight' => '400',
					'src'        => "https://example.org/wp-content/uploads/fonts/{$slug}.woff2",
				),
			),
		);
	}

	/**
	 * Creates a theme's global styles post.
	 *
	 * @param string $stylesheet Theme stylesheet.
	 * @param array  $config     Global styles settings and styles.
	 * @return int The global styles post ID.
	 */
	private function create_global_styles( $stylesheet, $config ) {
		$config = array_merge(
			array(
				'version'                     => WP_Theme_JSON_Gutenberg::LATEST_SCHEMA,
				'isGlobalStylesUserThemeJSON' => true,
			),
			$config
		);

		return self::factory()->post->create(
			array(
				'post_type'    => 'wp_global_styles',
				'post_status'  => 'publish',
				'post_title'   => 'Custom Styles',
				'post_name'    => "wp-global-styles-{$stylesheet}",
				'post_content' => wp_json_encode( $config ),
			)
		);
	}

	/**
	 * Creates a font family post, as the Font Library does.
	 *
	 * @param string $slug Font family slug.
	 * @return int The font family post ID.
	 */
	private function create_font_family( $slug ) {
		return self::factory()->post->create(
			array(
				'post_type'    => 'wp_font_family',
				'post_status'  => 'publish',
				'post_title'   => ucwords( str_replace( '-', ' ', $slug ) ),
				'post_name'    => $slug,
				'post_content' => wp_json_encode( array( 'fontFamily' => $slug ) ),
			)
		);
	}

	/**
	 * Returns a global styles post's decoded content.
	 *
	 * @param int $global_styles_id Global styles post ID.
	 * @return array The global styles settings and styles.
	 */
	private function get_config( $global_styles_id ) {
		return json_decode( get_post( $global_styles_id )->post_content, true );
	}

	public function test_removes_the_font_family_from_every_theme() {
		$theme_a = $this->create_global_styles(
			'theme-a',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array(
								$this->font_family( 'deleted-font' ),
								$this->font_family( 'kept-font' ),
							),
						),
					),
				),
			)
		);
		$theme_b = $this->create_global_styles(
			'theme-b',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array( $this->font_family( 'deleted-font' ) ),
						),
					),
				),
			)
		);

		wp_delete_post( $this->create_font_family( 'deleted-font' ), true );

		$this->assertSame(
			array( 'kept-font' ),
			wp_list_pluck( $this->get_config( $theme_a )['settings']['typography']['fontFamilies']['custom'], 'slug' ),
			'The deleted font family should be removed and the others kept.'
		);
		$this->assertSame(
			array(),
			$this->get_config( $theme_b )['settings']['typography']['fontFamilies']['custom'],
			'The deleted font family should be removed from every theme.'
		);
	}

	public function test_removes_the_styles_that_use_the_font_family() {
		$global_styles_id = $this->create_global_styles(
			'theme-a',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array(
								$this->font_family( 'deleted-font' ),
								$this->font_family( 'kept-font' ),
							),
						),
					),
				),
				'styles'   => array(
					'color'      => array( 'text' => '#111111' ),
					'typography' => array(
						'fontFamily' => 'var(--wp--preset--font-family--deleted-font)',
						'fontSize'   => '18px',
					),
					'elements'   => array(
						'heading' => array(
							'typography' => array(
								'fontFamily' => 'var:preset|font-family|deleted-font',
							),
						),
						'button'  => array(
							'typography' => array(
								'fontFamily' => 'var(--wp--preset--font-family--kept-font)',
							),
						),
					),
					'blocks'     => array(
						'core/paragraph' => array(
							'typography' => array(
								'fontFamily' => 'var(--wp--preset--font-family--deleted-font)',
							),
						),
					),
				),
			)
		);

		wp_delete_post( $this->create_font_family( 'deleted-font' ), true );

		$this->assertSame(
			array(
				'color'      => array( 'text' => '#111111' ),
				'typography' => array( 'fontSize' => '18px' ),
				'elements'   => array(
					'button' => array(
						'typography' => array(
							'fontFamily' => 'var(--wp--preset--font-family--kept-font)',
						),
					),
				),
			),
			$this->get_config( $global_styles_id )['styles'],
			'Only the styles that use the deleted font family should be removed, along with groups left empty.'
		);
	}

	public function test_leaves_global_styles_without_the_font_family_unchanged() {
		$global_styles_id = $this->create_global_styles(
			'theme-a',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array( $this->font_family( 'kept-font' ) ),
						),
					),
				),
				'styles'   => array(
					'typography' => array(
						'fontFamily' => 'var(--wp--preset--font-family--kept-font)',
					),
				),
			)
		);
		$content_before   = get_post( $global_styles_id )->post_content;

		wp_delete_post( $this->create_font_family( 'deleted-font' ), true );

		$this->assertSame( $content_before, get_post( $global_styles_id )->post_content );
	}

	public function test_ignores_deleted_posts_of_other_post_types() {
		$global_styles_id = $this->create_global_styles(
			'theme-a',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array( $this->font_family( 'deleted-font' ) ),
						),
					),
				),
			)
		);
		$content_before   = get_post( $global_styles_id )->post_content;

		$post_id = self::factory()->post->create( array( 'post_name' => 'deleted-font' ) );
		wp_delete_post( $post_id, true );

		$this->assertSame( $content_before, get_post( $global_styles_id )->post_content );
	}

	public function test_keeps_custom_css_when_the_current_user_cannot_save_it() {
		$global_styles_id = $this->create_global_styles(
			'theme-a',
			array(
				'settings' => array(
					'typography' => array(
						'fontFamilies' => array(
							'custom' => array( $this->font_family( 'deleted-font' ) ),
						),
					),
				),
				'styles'   => array(
					'css' => 'body { letter-spacing: 0.01em; }',
				),
			)
		);

		// An author can't save unfiltered HTML, so the content filters run on save.
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'author' ) ) );
		$this->assertNotFalse(
			has_filter( 'content_save_pre', 'gutenberg_filter_global_styles_post' ),
			'The global styles content filter should run for this user.'
		);
		wp_delete_post( $this->create_font_family( 'deleted-font' ), true );

		$config = $this->get_config( $global_styles_id );
		$this->assertSame( array(), $config['settings']['typography']['fontFamilies']['custom'] );
		$this->assertSame( 'body { letter-spacing: 0.01em; }', $config['styles']['css'] );
		$this->assertNotFalse(
			has_filter( 'content_save_pre', 'wp_filter_post_kses' ),
			'The content filters should be restored afterwards.'
		);
		$this->assertNotFalse(
			has_filter( 'content_save_pre', 'gutenberg_filter_global_styles_post' ),
			'The global styles content filter should be restored afterwards.'
		);
	}
}
