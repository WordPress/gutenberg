<?php
/**
 * Filterable list of note reaction emoji for WordPress 7.3.
 *
 * @package gutenberg
 */

/**
 * Returns the hex key a reaction with the given emoji is stored under.
 *
 * The key is the emoji's code points in lowercase hex, padded to four digits
 * and joined by `-`, with U+FE0F dropped: `2764` for ❤️.
 *
 * @since 7.3.0
 *
 * @param string $emoji The emoji.
 * @return string The hex key, or an empty string when the emoji is not valid
 *                UTF-8.
 *
 * @phpstan-return lowercase-string
 */
function gutenberg_get_note_reaction_key( string $emoji ): string {
	$chars = preg_split( '//u', $emoji, -1, PREG_SPLIT_NO_EMPTY );
	if ( ! $chars ) {
		return '';
	}

	$code_points = array();
	foreach ( $chars as $char ) {
		$code_point = (int) mb_ord( $char );
		if ( 0xFE0F !== $code_point ) {
			$code_points[] = str_pad( dechex( $code_point ), 4, '0', STR_PAD_LEFT );
		}
	}

	return strtolower( implode( '-', $code_points ) );
}

/**
 * Returns the emoji a note can be reacted with.
 *
 * @since 7.3.0
 *
 * @return array[] {
 *     The emoji, in display order.
 *
 *     @type array ...$0 {
 *         @type string $emoji   The emoji, eg. ❤️.
 *         @type string $hex_key The key its reactions are stored under, eg. `2764`.
 *         @type string $label   The emoji's name, lowercase, eg. `heart`.
 *     }
 * }
 *
 * @phpstan-return list<array{ emoji: non-empty-string, hex_key: lowercase-string&non-empty-string, label: string }>
 */
function gutenberg_get_note_reaction_emojis(): array {
	// Labels are lowercase since they also appear mid-sentence, eg. in the
	// reaction pill's tooltip.
	$default_emojis = array(
		array(
			'emoji' => '👍',
			'label' => _x( 'thumbs up', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '➕',
			'label' => _x( 'plus', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '❤️',
			'label' => _x( 'heart', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '🎉',
			'label' => _x( 'celebration', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '😄',
			'label' => _x( 'smile', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '👀',
			'label' => _x( 'eyes', 'emoji reaction', 'gutenberg' ),
		),
		array(
			'emoji' => '🚀',
			'label' => _x( 'rocket', 'emoji reaction', 'gutenberg' ),
		),
	);

	/**
	 * Filters the emoji a note can be reacted with.
	 *
	 * Add entries to offer more emoji, or remove them to offer fewer. An
	 * empty list turns off adding reactions; existing reactions still show
	 * and can be removed by their authors.
	 *
	 * The editor renders each emoji as text, exactly as given here, so use
	 * the fully qualified emoji and pick ones the fonts on your users'
	 * systems can display: newer emoji and flags do not render everywhere.
	 *
	 * @since 7.3.0
	 *
	 * @param array[] $emojis {
	 *     The emoji to offer, in display order.
	 *
	 *     @type array ...$0 {
	 *         @type string $emoji The emoji, eg. 🦄.
	 *         @type string $label The emoji's name, lowercase, eg. `unicorn`.
	 *     }
	 * }
	 */
	$emojis = apply_filters( 'wp_note_reaction_emojis', $default_emojis );

	if ( ! is_array( $emojis ) ) {
		$emojis = $default_emojis;
	}

	// Drop malformed entries and duplicate keys, keeping the first label.
	$sanitized = array();
	foreach ( $emojis as $emoji ) {
		if ( ! is_array( $emoji ) || ! isset( $emoji['emoji'], $emoji['label'] ) || ! is_string( $emoji['emoji'] ) || ! is_string( $emoji['label'] ) ) {
			continue;
		}

		$char    = trim( $emoji['emoji'] );
		$hex_key = gutenberg_get_note_reaction_key( $char );
		$label   = sanitize_text_field( $emoji['label'] );
		if ( '' === $char || '' === $hex_key || '' === $label || isset( $sanitized[ $hex_key ] ) ) {
			continue;
		}

		$sanitized[ $hex_key ] = array(
			'emoji'   => $char,
			'hex_key' => $hex_key,
			'label'   => $label,
		);
	}

	return array_values( $sanitized );
}

/**
 * Returns the hex keys of the emoji a note reaction accepts.
 *
 * Each key is the emoji's lowercase code points, padded to four digits.
 *
 * @since 7.3.0
 *
 * @return string[] The keys of the emoji from `gutenberg_get_note_reaction_emojis()`.
 *
 * @phpstan-return list<lowercase-string&non-empty-string>
 */
function gutenberg_get_note_reaction_keys(): array {
	return array_column( gutenberg_get_note_reaction_emojis(), 'hex_key' );
}

/**
 * Passes the reaction emoji to the editor, so the reaction menu offers the
 * same emoji the REST API accepts.
 *
 * The `noteReactionEmojis` setting is internal and may change: extend the
 * list through the `wp_note_reaction_emojis` filter instead.
 *
 * @since 7.3.0
 *
 * @param array $settings Block editor settings.
 * @return array Block editor settings with `noteReactionEmojis` added.
 *
 * @phpstan-param array<string, mixed> $settings
 * @phpstan-return array<string, mixed>
 */
function gutenberg_add_note_reaction_emojis_setting( $settings ): array {
	$settings['noteReactionEmojis'] = gutenberg_get_note_reaction_emojis();
	return $settings;
}
add_filter( 'block_editor_settings_all', 'gutenberg_add_note_reaction_emojis_setting' );
