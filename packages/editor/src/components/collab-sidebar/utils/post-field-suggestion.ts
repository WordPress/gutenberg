import { findPostAttributeOps } from '../../suggestion-mode/operations';
import { getSuggestionNote } from '../../suggestion-mode/suggestion-store';

/**
 * Whether a note is an undecided suggestion on a post field (the title, the
 * excerpt, a taxonomy...), which targets the post itself and not a block.
 *
 * @param thread Root note thread.
 * @return True for an open post field suggestion.
 */
export function isOpenPostFieldSuggestion( thread: any ): boolean {
	const note = getSuggestionNote( thread );
	// A decided suggestion stays `hold` until the post is saved.
	if ( ! note?.awaitingDecision ) {
		return false;
	}
	return findPostAttributeOps( note.payload?.operations ).length > 0;
}
