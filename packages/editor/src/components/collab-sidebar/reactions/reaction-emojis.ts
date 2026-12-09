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
	// Lowercase, since it also appears mid-sentence ("reacted with heart").
	label: string;
}

/**
 * The emoji stored under a hex key, for a reaction whose emoji the site no
 * longer offers.
 *
 * @param hexKey The storage key, e.g. `2764`.
 * @return The emoji, or the key itself when it is malformed.
 */
export function hexKeyToEmoji( hexKey: string ): string {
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
 * Builds the reaction emoji from the `noteReactionEmojis` editor setting.
 *
 * @param setting The setting's value.
 * @return The reaction emoji, or none when the setting is missing.
 */
export function getReactionEmojisFromSetting(
	setting: ReactionEmojiSetting[] = []
): ReactionEmoji[] {
	return setting.map( ( { emoji, hex_key: hexKey, label } ) => ( {
		emoji,
		hexKey,
		label,
	} ) );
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
