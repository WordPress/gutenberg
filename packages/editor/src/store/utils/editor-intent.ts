import { EDITOR_INTENT_EDIT, EDITOR_INTENT_SUGGEST } from '../constants';
import type { EditorIntent } from '../constants';
import type { EditorState } from '../types';

/**
 * The intent the editor is in on the entity it currently edits.
 *
 * The suggest intent holds only on the post it was chosen on. On any other
 * entity the editor is editing, without forgetting the choice, so it is
 * suggesting again when it returns to that post.
 *
 * @param state Editor store state.
 * @return `suggest` or `edit`.
 */
export function getEffectiveEditorIntent(
	state: Partial<
		Pick<
			EditorState,
			'editorIntent' | 'editorIntentPost' | 'postType' | 'postId'
		>
	>
): EditorIntent {
	const chosenOn = state.editorIntentPost;
	return state.editorIntent === EDITOR_INTENT_SUGGEST &&
		!! chosenOn &&
		chosenOn.postType === ( state.postType ?? null ) &&
		chosenOn.postId === ( state.postId ?? null )
		? EDITOR_INTENT_SUGGEST
		: EDITOR_INTENT_EDIT;
}
