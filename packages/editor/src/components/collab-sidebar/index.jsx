import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { useViewportMatch } from '@wordpress/compose';
import { __experimentalUseSlot as useSlot } from '@wordpress/components';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { comment as commentIcon } from '@wordpress/icons';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as interfaceStore } from '@wordpress/interface';
import { store as preferencesStore } from '@wordpress/preferences';
import PluginSidebar from '../plugin-sidebar';
import { ALL_NOTES_SIDEBAR } from './constants';
import { Notes } from './notes';
import { NotesDisplayModeMenu } from './notes-display-mode-menu';
import {
	DEFAULT_NOTES_FILTERS,
	NotesFilters,
	hasActiveNotesFilters,
} from './notes-filters';
import { store as editorStore } from '../../store';
import { AddNoteMenuItem } from './add-note-menu-item';
import { AddNoteToolbarButton } from './add-note-toolbar-button';
import { NoteHighlightStyles } from './note-highlight-styles';
import {
	NoteDraftsContext,
	useNoteActions,
	useNoteSelection,
	useNoteThreads,
	usePickNote,
} from './hooks';
import PostTypeSupportCheck from '../post-type-support-check';
import { CanvasMargin, FULL_TIER } from '../visual-editor/canvas-margin';
import { unlock } from '../../lock-unlock';

/**
 * Whether the canvas margin only has room for minimized notes. Mirrors the
 * container query in `style.scss`, for state CSS can't expose.
 *
 * @param {Object}   slotRef Ref to the canvas margin slot.
 * @param {?Element} fill    The notes in the margin; the slot exists once they mount.
 * @return {boolean} Whether the margin is in its compact tier.
 */
function useIsCanvasMarginCompact( slotRef, fill ) {
	const [ isCompact, setIsCompact ] = useState( false );

	useLayoutEffect( () => {
		// The slot's parent is the box the container query measures.
		const container = slotRef?.current?.parentElement;
		if ( ! fill || ! container ) {
			return;
		}
		const update = () =>
			setIsCompact( container.clientWidth < FULL_TIER.minCanvasWidth );
		const { ResizeObserver } = container.ownerDocument.defaultView;
		const observer = new ResizeObserver( update );
		observer.observe( container );
		update();
		return () => observer.disconnect();
	}, [ slotRef, fill ] );

	return isCompact;
}

function NotesSidebar( { postId, drafts } ) {
	const sidebarRef = useRef( null );
	const isLargeViewport = useViewportMatch( 'medium' );
	const { ref: canvasMarginRef } = useSlot( CanvasMargin.name );

	const { clientIds, isClassicBlock } = useSelect( ( select ) => {
		const { getSelectedBlockClientIds, getBlockName } =
			select( blockEditorStore );
		const _clientIds = getSelectedBlockClientIds();
		return {
			clientIds: _clientIds,
			isClassicBlock: _clientIds.some(
				( id ) => getBlockName( id ) === 'core/freeform'
			),
		};
	}, [] );
	const { notesDisplayMode, selectedNoteId, isAllNotesSidebarOpen } =
		useSelect( ( select ) => {
			const { get } = select( preferencesStore );
			return {
				notesDisplayMode: get( 'core', 'notesDisplayMode' ),
				selectedNoteId: unlock(
					select( editorStore )
				).getSelectedNote(),
				isAllNotesSidebarOpen:
					select( interfaceStore ).getActiveComplementaryArea(
						'core'
					) === ALL_NOTES_SIDEBAR,
			};
		}, [] );
	const { getActiveComplementaryArea } = useSelect( interfaceStore );
	const { notes, unresolvedNotes } = useNoteThreads( postId );
	const { onStart, onDiscard } = useNoteActions();
	// Here rather than in `Notes`, which unmounts with its surface: a draft
	// must be restored on block selection even while no note is shown.
	// Floating notes don't list resolved threads, so don't select one there.
	useNoteSelection( {
		notes: isAllNotesSidebarOpen ? notes : unresolvedNotes,
		drafts,
		onDiscard,
	} );

	const { enableComplementaryArea } = useDispatch( interfaceStore );
	const { set: setPreference } = useDispatch( preferencesStore );
	const pickNote = usePickNote( { drafts, onDiscard } );

	const areNotesHidden = notesDisplayMode === 'hidden';
	const [ filters, setFilters ] = useState( DEFAULT_NOTES_FILTERS );

	// Fallback to "All notes" sidebar on smaller viewports or a narrow canvas.
	const showAllNotesSidebar =
		notes.length > 0 || ! isLargeViewport || isAllNotesSidebarOpen;
	const selectedThread = notes.find(
		( thread ) => thread.id === selectedNoteId
	);
	// A just-saved note isn't listed yet, so it still floats.
	const canSelectedNoteFloat =
		selectedNoteId !== undefined && selectedThread?.status !== 'approved';
	const hasFloatingNotes =
		isLargeViewport &&
		( unresolvedNotes.length > 0 || canSelectedNoteFloat );
	// "All notes" lists the same threads, so floating notes yield to it.
	const showFloatingNotes =
		hasFloatingNotes && ! areNotesHidden && ! isAllNotesSidebarOpen;
	const [ floatingNotesElement, setFloatingNotesElement ] = useState( null );
	const isCanvasMarginCompact = useIsCanvasMarginCompact(
		canvasMarginRef,
		floatingNotesElement
	);
	const areNotesMinimized =
		notesDisplayMode === 'minimized' || isCanvasMarginCompact;

	function focusNote( {
		targetClientIds,
		noteId: targetNoteId,
		isApproved,
	} ) {
		const [ targetClientId ] = targetClientIds;
		if ( ! targetClientId ) {
			return;
		}

		// The margin hides on a narrow, resizable or zoomed-out canvas.
		const hasCanvasMargin =
			isLargeViewport && !! canvasMarginRef?.current?.checkVisibility();
		if ( isApproved || ! hasCanvasMargin ) {
			enableComplementaryArea( 'core', ALL_NOTES_SIDEBAR );
		} else if (
			areNotesHidden &&
			getActiveComplementaryArea( 'core' ) !== ALL_NOTES_SIDEBAR
		) {
			// Acting on a note brings hidden notes back.
			setPreference( 'core', 'notesDisplayMode', 'full' );
		}

		if ( targetNoteId === 'new' ) {
			onStart( targetClientIds );
		}

		// A special case for the List View, where block selection isn't required to trigger an action.
		// The action won't do anything if the block is already selected.
		pickNote( targetNoteId, targetClientId, { focus: true } );
	}

	function addNewNote( targetClientIds ) {
		return focusNote( {
			targetClientIds,
			noteId: 'new',
			isApproved: false,
		} );
	}

	useShortcut(
		'core/editor/new-note',
		( event ) => {
			event.preventDefault();
			addNewNote( clientIds );
		},
		{
			isDisabled: isClassicBlock || ! clientIds.length,
		}
	);

	return (
		<>
			<NoteHighlightStyles
				threads={ unresolvedNotes }
				selectedId={ selectedNoteId }
				isHidden={ areNotesHidden && ! isAllNotesSidebarOpen }
			/>
			<AddNoteMenuItem onClick={ addNewNote } />
			{ notes.length > 0 && (
				<AddNoteToolbarButton
					count={
						notes.filter( ( thread ) =>
							clientIds.some( ( id ) =>
								thread.blockClientIds.includes( id )
							)
						).length
					}
					onClick={ addNewNote }
				/>
			) }
			<NotesDisplayModeMenu
				hasFloatingNotes={ hasFloatingNotes }
				hasAllNotes={ showAllNotesSidebar }
			/>
			{ showAllNotesSidebar && (
				// No `name`, so the sidebar doesn't add itself to the "Panels"
				// menu; the "Notes" submenu toggles it instead.
				<PluginSidebar
					identifier={ ALL_NOTES_SIDEBAR }
					title={ __( 'All notes' ) }
					header={
						<h2 className="interface-complementary-area-header__title">
							{ __( 'All notes' ) }
						</h2>
					}
					icon={ commentIcon }
					closeLabel={ __( 'Close Notes' ) }
				>
					{ ( notes.length > 0 ||
						hasActiveNotesFilters( filters ) ) && (
						<NotesFilters
							filters={ filters }
							onChange={ setFilters }
						/>
					) }
					<NoteDraftsContext.Provider value={ drafts }>
						<Notes
							notes={ notes }
							sidebarRef={ sidebarRef }
							filters={ filters }
						/>
					</NoteDraftsContext.Provider>
				</PluginSidebar>
			) }
			{ showFloatingNotes && (
				<CanvasMargin.Fill>
					<div
						ref={ setFloatingNotesElement }
						role="region"
						aria-label={ __( 'Notes' ) }
						className={ clsx( 'editor-collab-sidebar-overlay', {
							'is-minimized': notesDisplayMode === 'minimized',
						} ) }
					>
						<NoteDraftsContext.Provider value={ drafts }>
							<Notes
								notes={ unresolvedNotes }
								sidebarRef={ sidebarRef }
								isFloating
								isMinimized={ areNotesMinimized }
							/>
						</NoteDraftsContext.Provider>
					</div>
				</CanvasMargin.Fill>
			) }
		</>
	);
}

export default function NotesSidebarContainer() {
	const [ drafts ] = useState( () => new Map() );
	const { postId, editorMode, revisionsMode, isDistractionFree } = useSelect(
		( select ) => {
			const { getCurrentPostId, getEditorMode, isRevisionsMode } = unlock(
				select( editorStore )
			);
			return {
				postId: getCurrentPostId(),
				editorMode: getEditorMode(),
				revisionsMode: isRevisionsMode(),
				isDistractionFree: select( preferencesStore ).get(
					'core',
					'distractionFree'
				),
			};
		},
		[]
	);

	if ( ! postId || typeof postId !== 'number' ) {
		return null;
	}

	// Hide Notes sidebar for Code Editor and in-editor revision mode.
	if ( editorMode === 'text' || revisionsMode ) {
		return null;
	}

	return (
		<PostTypeSupportCheck supportKeys="editor.notes">
			{ isDistractionFree ? (
				<AddNoteMenuItem isDistractionFree />
			) : (
				<NotesSidebar postId={ postId } drafts={ drafts } />
			) }
		</PostTypeSupportCheck>
	);
}
