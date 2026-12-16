import { __ } from '@wordpress/i18n';
import { useEffect, useRef } from '@wordpress/element';
import type { FocusEvent } from 'react';
import { __experimentalUseFocusOutside as useFocusOutside } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { NoteCard } from './note-card';
import { NoteForm } from './note-form';
import { FloatingContainer, type FloatingProps } from './floating-container';
import { isFocusInBlocks } from './utils/dom';
import { useNoteActions, useNoteDraft } from './hooks';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useNoteLock } from './use-note-lock';

const { useBlockElement } = unlock( blockEditorPrivateApis );

export function AddNote( {
	clientIds,
	floating,
}: {
	clientIds: string[];
	floating?: FloatingProps;
} ) {
	const [ clientId ] = clientIds;
	const blockElement = useBlockElement( clientId );
	const { toggleBlockHighlight } = useDispatch( blockEditorStore );
	const { selectNote } = unlock( useDispatch( editorStore ) );
	const { getSelectedNote } = unlock( useSelect( editorStore ) );
	const { onCreate, onDiscard } = useNoteActions();
	const isSubmittingRef = useRef( false );
	const { initialValue, setDraft, hasDraft } = useNoteDraft( clientId );
	const isCreateLocked = useNoteLock().lockedActions.has( 'create' );

	// A lock applied after the form opened: drop what starting the note left behind.
	useEffect( () => {
		if ( isCreateLocked ) {
			onDiscard( clientIds );
			toggleBlockHighlight( clientId, false );
			selectNote( undefined );
		}
	}, [
		isCreateLocked,
		clientIds,
		clientId,
		onDiscard,
		toggleBlockHighlight,
		selectNote,
	] );

	/*
	 * Dismiss the form once focus leaves it. `useFocusOutside` keeps the form
	 * open while focus stays in UI it owns: format popovers (e.g. the Cmd+K
	 * link UI) portal out of the form's DOM, but their focus events still
	 * bubble here through the React tree. It also ignores window/tab blur.
	 */
	const focusOutside = useFocusOutside( ( event: FocusEvent ) => {
		// Keep the form open when focus returns to it, e.g. on link popover Escape.
		if (
			event.relatedTarget?.closest(
				'.editor-collab-sidebar-panel__add-note'
			)
		) {
			return;
		}
		// Never dismiss mid-submit; clicking "Add note" blurs before it settles.
		if ( isSubmittingRef.current ) {
			return;
		}
		// In the form's blocks, the caret events decide; dismissing here too would race them.
		if ( isFocusInBlocks( blockElement?.ownerDocument, clientIds ) ) {
			return;
		}

		/*
		 * Selection may have moved on before this deferred callback runs; only
		 * clear it while this still owns the selection, or it would wipe out the
		 * newly selected note.
		 */
		if ( getSelectedNote() === 'new' && ! hasDraft() ) {
			onDiscard( clientIds );
			toggleBlockHighlight( clientId, false );
			selectNote( undefined );
		}
	} );

	const unselectNote = () => {
		setDraft( '' );
		onDiscard( clientIds );
		selectNote( undefined );
		blockElement?.focus();
		toggleBlockHighlight( clientId, false );
	};

	if ( isCreateLocked ) {
		return null;
	}

	return (
		<FloatingContainer
			floating={ floating }
			className="editor-collab-sidebar-panel__add-note is-selected"
			gap="md"
			tabIndex={ 0 }
			aria-label={ __( 'New note' ) }
			role="treeitem"
			{ ...focusOutside }
		>
			<NoteCard>
				<NoteForm
					onSubmit={ async ( inputComment ) => {
						isSubmittingRef.current = true;
						try {
							/*
							 * The create action resolves `undefined` when the
							 * save fails (it surfaces its own error notice);
							 * keep the form open so the draft isn't lost.
							 */
							const savedRecord = await onCreate( {
								content: inputComment,
							} );
							if ( savedRecord ) {
								selectNote( savedRecord.id, { focus: true } );
							}
							return savedRecord;
						} finally {
							isSubmittingRef.current = false;
						}
					} }
					onCancel={ unselectNote }
					initialValue={ initialValue }
					onChange={ setDraft }
					labels={ {
						input: __( 'New note' ),
						placeholder: __( 'Add a note or @ mention' ),
					} }
				/>
			</NoteCard>
		</FloatingContainer>
	);
}
