/**
 * Reads the notes again after a post save that can settle a decision.
 *
 * Accept and Reject leave a note provisional (`applied-unsaved` /
 * `rejected-unsaved`), and the server's save pass makes it final. The save
 * response carries the post, not its notes, so without this the sidebar keeps
 * asking to "Save the post to keep this decision." until a reload.
 */
import { useRegistry, useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { STORE_NAME } from '../../store/constants';
import { hasNotesSupport } from './gate';
import { isProvisionalStatus } from './suggestion-status';
import { useSuggestionStore } from './suggestion-store';
import type { SuggestionNote } from './suggestion-store';

/**
 * Whether any of the notes carries a decision a post save can make final.
 *
 * @param notes The post's notes.
 * @return True when a note is provisional.
 */
export function hasProvisionalDecision(
	notes: SuggestionNote[] | null | undefined
) {
	return !! notes?.some( ( note ) => isProvisionalStatus( note.status ) );
}

/**
 * Invisible component that refreshes the note list once a save succeeds
 * while a provisional decision is listed.
 *
 * @return Renders nothing.
 */
export default function SuggestionDecisionRefresh() {
	const registry = useRegistry();
	const store = useSuggestionStore();
	const { isSaving, postId, supportsNotes } = useSelect( ( select ) => {
		const editor = select( STORE_NAME ) as any;
		return {
			isSaving: editor.isSavingPost(),
			postId: editor.getCurrentPostId(),
			supportsNotes: hasNotesSupport( select ),
		};
	}, [] );
	const wasSavingRef = useRef( false );

	useEffect( () => {
		if ( isSaving ) {
			wasSavingRef.current = true;
			return;
		}
		if ( ! wasSavingRef.current ) {
			return;
		}
		wasSavingRef.current = false;
		if (
			! supportsNotes ||
			typeof postId !== 'number' ||
			! (
				registry.select( STORE_NAME ) as any
			 ).didPostSaveRequestSucceed()
		) {
			return;
		}
		if ( hasProvisionalDecision( store.getPostSuggestions( postId ) ) ) {
			store.invalidatePostSuggestions( postId );
		}
	}, [ isSaving, postId, supportsNotes, registry, store ] );

	return null;
}
