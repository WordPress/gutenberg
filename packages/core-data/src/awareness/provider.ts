import { store as blockEditorStore } from '@wordpress/block-editor';
import { resolveSelect, select, subscribe } from '@wordpress/data';
import { STORE_NAME as coreStore } from '../name';
import type { WPBlockSelection } from '../types';
import type { CollaboratorInfo } from './types';
import { generateCollaboratorInfo } from './utils';

/**
 * Resolve this client's identity, falling back to an anonymous collaborator
 * when WordPress cannot supply the current user.
 *
 * @param clientId The provider's ID for this tab.
 * @param onReady  Receives the identity as soon as the user resolves.
 * @return The identity to publish for this client.
 */
export async function getCollaboratorInfo(
	clientId: number,
	onReady?: ( info: CollaboratorInfo ) => void
): Promise< CollaboratorInfo > {
	let user;
	try {
		user = await resolveSelect( coreStore ).getCurrentUser();
	} catch {
		// The provider remains responsible for authorization.
	}

	const info = generateCollaboratorInfo( user, clientId );
	onReady?.( info );
	return info;
}

// The block editor returns empty endpoints when nothing is selected.
export interface LocalSelection {
	selectionStart: Partial< WPBlockSelection >;
	selectionEnd: Partial< WPBlockSelection >;
	initialPosition?: number | null;
}

/**
 * Follow the local block editor selection, including changes without an edit.
 *
 * @param listener Receives the new and previous selections.
 * @return A function that stops tracking the selection.
 */
export function subscribeToSelectionChanges(
	listener: ( selection: LocalSelection, previous: LocalSelection ) => void
): () => void {
	const {
		getSelectionStart,
		getSelectionEnd,
		getSelectedBlocksInitialCaretPosition,
	} = select( blockEditorStore );
	let current: LocalSelection = {
		selectionStart: getSelectionStart(),
		selectionEnd: getSelectionEnd(),
		initialPosition: getSelectedBlocksInitialCaretPosition(),
	};

	return subscribe( () => {
		const selectionStart = getSelectionStart();
		const selectionEnd = getSelectionEnd();
		if (
			selectionStart === current.selectionStart &&
			selectionEnd === current.selectionEnd
		) {
			return;
		}

		const previous = current;
		current = {
			selectionStart,
			selectionEnd,
			initialPosition: getSelectedBlocksInitialCaretPosition(),
		};
		listener( current, previous );
	}, blockEditorStore );
}
