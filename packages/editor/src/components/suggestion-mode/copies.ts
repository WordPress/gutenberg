/**
 * One change that shows in more than one block.
 *
 * An import can show a split, joined or moved paragraph as an old and a new
 * block, and a change inside it then has a note in each. The notes carry one
 * `copyOf` token and are decided together. This is not a group: a copy that
 * is gone or cannot be decided leaves the others free.
 */
import type { SuggestionNote } from './suggestion-store';

/**
 * Whether two notes were written by the same author. An imported author has
 * no user, only a name.
 *
 * @param note  A note.
 * @param other Another note.
 * @return True when they were.
 */
export function isSameAuthor(
	note: SuggestionNote,
	other: SuggestionNote
): boolean {
	return (
		note.authorId === other.authorId && note.authorName === other.authorName
	);
}

/**
 * Whether a note is another copy of the same change. The token is written by
 * the suggester, so it only counts between notes of one author on one post.
 *
 * @param note  A note.
 * @param other Another note.
 * @return True when it is.
 */
export function isCopyOf(
	note: SuggestionNote,
	other: SuggestionNote
): boolean {
	return (
		note.id !== other.id &&
		!! note.payload?.copyOf &&
		note.payload.copyOf === other.payload?.copyOf &&
		note.postId === other.postId &&
		isSameAuthor( note, other )
	);
}
