import { _x } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

/**
 * A reaction emoji.
 */
export interface ReactionEmoji {
	emoji: string;
	// The storage key: lowercase code points padded to four digits and
	// joined by `-`, with U+FE0F stripped (e.g. `2764` for ❤️). ASCII keys
	// sidestep utf8/utf8mb4 portability issues on the comments table. The
	// server accepts the keys in the `wp_note_reaction_emojis` list.
	hexKey: string;
	label: string;
	sentenceLabel: string;
}

/**
 * The default reaction emoji, which carry the editor's own translations.
 * `label` names the emoji on its own
 * (picker items, the reaction count label). `sentenceLabel` is only used in
 * the "reacted with" sentences, so translators can give it whatever form
 * that phrase needs.
 */
export const REACTION_EMOJIS: ReactionEmoji[] = [
	{
		emoji: '👍',
		hexKey: '1f44d',
		label: _x( 'Thumbs up', 'emoji reaction' ),
		sentenceLabel: _x(
			'thumbs up',
			'emoji reaction, after "reacted with"'
		),
	},
	{
		emoji: '➕',
		hexKey: '2795',
		label: _x( 'Plus', 'emoji reaction' ),
		sentenceLabel: _x( 'plus', 'emoji reaction, after "reacted with"' ),
	},
	{
		emoji: '❤️',
		hexKey: '2764',
		label: _x( 'Heart', 'emoji reaction' ),
		sentenceLabel: _x( 'heart', 'emoji reaction, after "reacted with"' ),
	},
	{
		emoji: '🎉',
		hexKey: '1f389',
		label: _x( 'Celebration', 'emoji reaction' ),
		sentenceLabel: _x(
			'celebration',
			'emoji reaction, after "reacted with"'
		),
	},
	{
		emoji: '😄',
		hexKey: '1f604',
		label: _x( 'Smile', 'emoji reaction' ),
		sentenceLabel: _x( 'smile', 'emoji reaction, after "reacted with"' ),
	},
	{
		emoji: '👀',
		hexKey: '1f440',
		label: _x( 'Eyes', 'emoji reaction' ),
		sentenceLabel: _x( 'eyes', 'emoji reaction, after "reacted with"' ),
	},
	{
		emoji: '🚀',
		hexKey: '1f680',
		label: _x( 'Rocket', 'emoji reaction' ),
		sentenceLabel: _x( 'rocket', 'emoji reaction, after "reacted with"' ),
	},
];

/**
 * The emoji stored under a hex key, for a reaction whose emoji the site no
 * longer offers.
 *
 * @param hexKey The storage key, e.g. `2764`.
 * @return The emoji, or the key itself when it is malformed.
 */
export function hexKeyToEmoji( hexKey: string ): string {
	const known = getReactionEmoji( REACTION_EMOJIS, hexKey );
	if ( known ) {
		return known.emoji;
	}
	try {
		return String.fromCodePoint(
			...hexKey
				.split( '-' )
				.map( ( codePoint ) => Number( `0x${ codePoint }` ) )
		);
	} catch {
		return hexKey;
	}
}

/**
 * The reaction emoji the editor offers. The server builds the list from the
 * `wp_note_reaction_emojis` filter, so the picker offers the same emoji the
 * REST API accepts. Offers none when the list is missing, since the
 * accepted emoji are then unknown.
 *
 * @return The reaction emoji, in display order.
 */
export function useReactionEmojis(): ReactionEmoji[] {
	const setting: ReactionEmojiSetting[] | undefined = useSelect(
		( select ) => unlock( select( editorStore ) ).getNoteReactionEmojis(),
		[]
	);
	return useMemo(
		() => getReactionEmojisFromSetting( setting ),
		[ setting ]
	);
}

/**
 * An entry of the `noteReactionEmojis` editor setting, which the server has
 * already sanitized.
 */
interface ReactionEmojiSetting {
	emoji: string;
	hex_key: string;
	label: string;
}

/**
 * Builds the reaction emoji from the `noteReactionEmojis` editor setting. A
 * default emoji keeps the editor's labels, which have a standalone and a
 * mid-sentence form; any other emoji uses the server's label for both.
 *
 * @param setting The setting's value.
 * @return The reaction emoji, or none when the setting is missing.
 */
export function getReactionEmojisFromSetting(
	setting: ReactionEmojiSetting[] = []
): ReactionEmoji[] {
	return setting.map(
		( { emoji, hex_key: hexKey, label } ) =>
			getReactionEmoji( REACTION_EMOJIS, hexKey ) ?? {
				emoji,
				hexKey,
				label,
				sentenceLabel: label,
			}
	);
}

/**
 * The reaction emoji stored under a hex key.
 *
 * @param emojis The reaction emoji to look in.
 * @param hexKey The storage key, e.g. `2764`.
 * @return The reaction emoji, or undefined for a key not in the list.
 */
export function getReactionEmoji(
	emojis: ReactionEmoji[],
	hexKey: string
): ReactionEmoji | undefined {
	return emojis.find( ( entry ) => entry.hexKey === hexKey );
}
