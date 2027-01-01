<?php
/**
 * Tests for the filterable list of note reaction emoji.
 *
 * @package gutenberg
 */
class Tests_Note_Reaction_Emojis extends WP_UnitTestCase {

	public function tear_down(): void {
		remove_all_filters( 'wp_note_reaction_emojis' );
		parent::tear_down();
	}

	public function test_defaults_to_the_seven_quick_reactions(): void {
		$this->assertSame(
			array( '1f44d', '2795', '2764', '1f389', '1f604', '1f440', '1f680' ),
			gutenberg_get_note_reaction_keys()
		);
	}

	public function test_filter_can_add_and_remove_emoji(): void {
		add_filter(
			'wp_note_reaction_emojis',
			static function ( $emojis ) {
				$emojis[] = array(
					'emoji' => '🦄',
					'label' => 'unicorn',
				);
				return array_slice( $emojis, 1 );
			}
		);

		$this->assertSame(
			array( '2795', '2764', '1f389', '1f604', '1f440', '1f680', '1f984' ),
			gutenberg_get_note_reaction_keys()
		);
	}

	public function test_filter_can_remove_every_emoji(): void {
		add_filter( 'wp_note_reaction_emojis', '__return_empty_array' );

		$this->assertSame( array(), gutenberg_get_note_reaction_emojis() );
	}

	public function test_falls_back_to_the_defaults_when_the_filter_returns_no_list(): void {
		add_filter( 'wp_note_reaction_emojis', '__return_null' );

		$this->assertCount( 7, gutenberg_get_note_reaction_keys() );
	}

	public function test_drops_malformed_and_duplicate_entries(): void {
		add_filter(
			'wp_note_reaction_emojis',
			static function () {
				return array(
					// U+FE0F stays in the emoji and is dropped from the key.
					array(
						'emoji' => "\u{2764}\u{FE0F}",
						'label' => 'heart',
					),
					// The same key again.
					array(
						'emoji' => "\u{2764}",
						'label' => 'red heart',
					),
					array(
						'emoji' => " \u{1F468}\u{200D}\u{1F4BB} ",
						'label' => '<b>technologist</b>',
					),
					array(
						'emoji' => "\xF0\x9F",
						'label' => 'invalid UTF-8',
					),
					array(
						'emoji' => '',
						'label' => 'empty',
					),
					array(
						'emoji' => 0x1f984,
						'label' => 'not a string',
					),
					array(
						'emoji' => "\u{1F984}",
						'label' => '',
					),
					array( 'emoji' => "\u{1F680}" ),
					"\u{1F389}",
				);
			}
		);

		$this->assertSame(
			array(
				array(
					'emoji'   => "\u{2764}\u{FE0F}",
					'hex_key' => '2764',
					'label'   => 'heart',
				),
				array(
					'emoji'   => "\u{1F468}\u{200D}\u{1F4BB}",
					'hex_key' => '1f468-200d-1f4bb',
					'label'   => 'technologist',
				),
			),
			gutenberg_get_note_reaction_emojis()
		);
	}

	/**
	 * Reactions are already stored under these keys, so the keys derived
	 * from the emoji must never change.
	 *
	 * @dataProvider data_reaction_keys
	 */
	public function test_derives_the_stored_key_from_an_emoji( string $emoji, string $hex_key ): void {
		$this->assertSame( $hex_key, gutenberg_get_note_reaction_key( $emoji ) );
	}

	/**
	 * @return array<string, array{ string, string }>
	 */
	public function data_reaction_keys(): array {
		return array(
			'single code point' => array( "\u{1F44D}", '1f44d' ),
			'three-byte'        => array( "\u{2795}", '2795' ),
			'U+FE0F dropped'    => array( "\u{2764}\u{FE0F}", '2764' ),
			'keycap, padded'    => array( "#\u{FE0F}\u{20E3}", '0023-20e3' ),
			'ZWJ sequence'      => array( "\u{1F468}\u{200D}\u{1F4BB}", '1f468-200d-1f4bb' ),
			'skin tone'         => array( "\u{261D}\u{1F3FD}", '261d-1f3fd' ),
		);
	}

	public function test_passes_the_emoji_to_the_editor(): void {
		$settings = apply_filters( 'block_editor_settings_all', array(), new WP_Block_Editor_Context() );

		$this->assertSame( gutenberg_get_note_reaction_emojis(), $settings['noteReactionEmojis'] );
	}
}
