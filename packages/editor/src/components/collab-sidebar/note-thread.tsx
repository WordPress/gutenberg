import clsx from 'clsx';
import {
	useContext,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import type {
	FocusEvent,
	KeyboardEvent,
	MouseEvent,
	RefObject,
	SyntheticEvent,
} from 'react';
import { Button as WCButton } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import {
	useDebounce,
	useEvent,
	__experimentalUseFocusOutside as useFocusOutside,
} from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { withIgnoreIMEEvents } from '@wordpress/keycodes';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { AddNote } from './add-note';
import { Note } from './note';
import { NoteCard } from './note-card';
import { NoteForm } from './note-form';
import { FloatingContainer } from './floating-container';
import {
	NoteDraftsContext,
	UnseenNotesContext,
	useNoteActions,
	useNoteDraft,
	usePickNote,
	type ThreadRecord,
} from './hooks';
import type { NoteId } from './utils/types';
import type { FloatingBoardProps, OnEditNote } from './types';
import { getNoteExcerpt } from './utils/display';
import {
	focusNoteThread,
	isFocusInBlocks,
	scrollNoteThreadIntoView,
} from './utils/dom';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const { useBlockElement } = unlock( blockEditorPrivateApis );

function NoteReply( {
	note,
	onEditNote,
	onAddReply,
	onCancel,
}: {
	note: ThreadRecord;
	onEditNote: OnEditNote;
	onAddReply: ( data: {
		content: string;
		parent?: number;
	} ) => Promise< unknown >;
	onCancel: ( event: SyntheticEvent ) => void;
} ) {
	const { initialValue, setDraft } = useNoteDraft( note.id );
	return (
		<NoteCard role="treeitem">
			<NoteForm
				onSubmit={ ( inputComment ) => {
					if ( 'approved' === note.status ) {
						// For reopening, include the content in the reopen action.
						return onEditNote( note, {
							status: 'hold',
							content: inputComment,
						} );
					}
					// For regular replies, add as separate comment.
					return onAddReply( {
						content: inputComment,
						parent: note.id,
					} );
				} }
				onCancel={ ( event ) => {
					setDraft( '' );
					onCancel( event );
				} }
				initialValue={ initialValue }
				onChange={ setDraft }
				labels={ {
					submit:
						'approved' === note.status
							? __( 'Reopen & Reply' )
							: __( 'Reply' ),
					input: sprintf(
						// translators: %1$s: note identifier, %2$s: author name
						__( 'Reply to note %1$s by %2$s' ),
						note.id as unknown as string,
						note.author_name
					),
					placeholder: __( 'Reply or @ mention' ),
				} }
			/>
		</NoteCard>
	);
}

export function NoteThread( {
	note,
	focusThreadOrAdjacent,
	isSelected,
	expandReplies = false,
	sidebarRef,
	floating,
	onKeyDown,
}: {
	note: ThreadRecord;
	focusThreadOrAdjacent: (
		thread: ThreadRecord,
		nextThread: ThreadRecord | null
	) => void;
	isSelected: boolean;
	expandReplies?: boolean;
	sidebarRef: RefObject< HTMLElement | null >;
	floating?: FloatingBoardProps;
	onKeyDown: ( event: KeyboardEvent ) => void;
} ) {
	const isFloating = !! floating;
	const { onCreate, onEdit, onDiscard, onDelete } = useNoteActions();
	const { selectBlock, toggleBlockHighlight } =
		useDispatch( blockEditorStore );
	const drafts = useContext( NoteDraftsContext );
	const { unseenNoteIds, markNoteSeen } = useContext( UnseenNotesContext );
	const isUnseen = [ note, ...( note.reply ?? [] ) ].some( ( { id } ) =>
		unseenNoteIds.has( id )
	);
	const pickNote = usePickNote( { drafts, onDiscard } );
	const { selectNote } = unlock( useDispatch( editorStore ) );
	const { getSelectedNote } = unlock( useSelect( editorStore ) );
	const relatedBlockElement = useBlockElement( note.blockClientId );
	const setBlockHighlight = useEvent( ( isHighlighted: boolean ) =>
		toggleBlockHighlight( note.blockClientId!, isHighlighted )
	);
	const debouncedSetBlockHighlight = useDebounce( setBlockHighlight, 50 );
	const floatingRef = useRef< HTMLDivElement >( null );
	const isKeyboardTabbingRef = useRef( false );
	// Minimized threads expand only while focused, not on block selection.
	const [ hasFocus, setHasFocus ] = useState( false );

	/*
	 * Reads the thread once it is selected and expanded. A layout effect, so a
	 * reply to the open thread never paints a dot. The height re-runs it when
	 * a selected pill expands through CSS alone.
	 */
	useLayoutEffect( () => {
		if ( ! isUnseen || ! isSelected ) {
			return;
		}
		const isExpanded =
			! isFloating ||
			floatingRef.current
				?.querySelector( '.editor-collab-sidebar-panel__note-body' )
				?.checkVisibility();
		if ( isExpanded ) {
			markNoteSeen( note.id );
		}
	}, [
		isUnseen,
		isSelected,
		hasFocus,
		isFloating,
		floating?.height,
		markNoteSeen,
		note.id,
	] );

	const registerThread = floating?.registerThread;
	const unregisterThread = floating?.unregisterThread;

	// Register block + floating elements with the board.
	// The board's ResizeObserver tracks height changes automatically.
	useEffect( () => {
		const floatingEl = floatingRef.current;
		if ( floatingEl && registerThread ) {
			registerThread( note.id, relatedBlockElement, floatingEl );
		}
		return () => unregisterThread?.( note.id );
	}, [ relatedBlockElement, note.id, registerThread, unregisterThread ] );

	// Scroll the thread into view when it becomes selected, and re-scroll
	// when its floating position or height settles after `useFloatingBoard`
	// recomputes. The canvas room follows the height, so an expanding thread
	// can only scroll fully into view once it's measured. An unplaced thread
	// sits at the panel's top, and scrolling to it scrolls the canvas there.
	const isPlaced = ! floating || floating.y !== undefined;
	useEffect( () => {
		if ( ! isSelected || ! isPlaced || ( note.id as NoteId ) === 'new' ) {
			return;
		}
		scrollNoteThreadIntoView( note.id, sidebarRef.current );
	}, [
		isSelected,
		isPlaced,
		floating?.y,
		floating?.height,
		note.id,
		sidebarRef,
	] );

	/*
	 * Deselect the thread once focus leaves it. `useFocusOutside` keeps the
	 * thread selected while focus stays in UI it owns: the delete dialog, the
	 * note actions menu and format popovers (e.g. the Cmd+K link UI) portal out
	 * of the thread's DOM, but their focus events still bubble here through the
	 * React tree. It also ignores window/tab blur.
	 */
	const focusOutside = useFocusOutside( ( event: FocusEvent ) => {
		setHasFocus( false );
		// When another note is clicked, do nothing because the current note is automatically closed.
		const isNoteFocused = event.relatedTarget?.closest(
			'.editor-collab-sidebar-panel__thread'
		);
		if ( isNoteFocused && ! isKeyboardTabbingRef.current ) {
			return;
		}

		// Drop the highlight, unless another note (possibly on the same block) now owns it.
		if ( ! isNoteFocused ) {
			// Discard a hover toggle still in flight so it can't re-highlight afterwards.
			debouncedSetBlockHighlight.cancel();
			setBlockHighlight( false );
		}

		// In the note's blocks, the caret events decide; deselecting here too would race them.
		if (
			isFocusInBlocks(
				relatedBlockElement?.ownerDocument,
				note.blockClientIds
			)
		) {
			return;
		}

		/*
		 * Selection may have moved on before this deferred callback runs; only
		 * clear it while this still owns the selection, or it would wipe out the
		 * newly selected note.
		 */
		if ( getSelectedNote() === note.id ) {
			onDeselectNote();
		}
	} );

	function onMouseEnter() {
		debouncedSetBlockHighlight( true );
	}

	function onMouseLeave() {
		debouncedSetBlockHighlight( false );
	}

	function onFocus( event: FocusEvent ) {
		// Cancel any pending deselect and highlight the related block.
		focusOutside.onFocus( event );
		setHasFocus( true );
		debouncedSetBlockHighlight.cancel();
		setBlockHighlight( true );
	}

	function onSelectNote() {
		if ( isSelected ) {
			return;
		}

		pickNote( note.id, note.blockClientId );
		focusNoteThread( note.id, sidebarRef.current );
	}

	function onDeselectNote() {
		selectNote( undefined );
		setBlockHighlight( false );
	}

	function handleResolve() {
		onEdit( note, { status: 'approved' } );
		onDeselectNote();
		if ( isFloating ) {
			relatedBlockElement?.focus();
		} else {
			focusThreadOrAdjacent( note, { ...note, status: 'approved' } );
		}
	}

	async function handleDelete( noteToDelete: ThreadRecord ) {
		const deleted = await onDelete( noteToDelete );
		// Leave the selection alone when the delete failed; the note is still there.
		if ( ! deleted ) {
			return;
		}

		if ( noteToDelete.parent !== 0 ) {
			// Move focus to the parent thread when a reply was deleted.
			selectNote( noteToDelete.parent );
			focusNoteThread( noteToDelete.parent, sidebarRef.current );
			return;
		}

		focusThreadOrAdjacent( note, null );
	}

	const allReplies = note?.reply || [];
	// Resolving is a thread-level state: it lives on the root note, and a
	// resolved thread is an archived conversation. Replies carry their own
	// status, so reaction controls have to read the root's.
	const isThreadResolved = 'approved' === note.status;
	const lastReply =
		allReplies.length > 0 ? allReplies[ allReplies.length - 1 ] : undefined;
	const restReplies = allReplies.length > 0 ? allReplies.slice( 0, -1 ) : [];
	// Search can match a collapsed reply, so show them all while searching.
	const showAllReplies = isSelected || expandReplies;

	const noteExcerpt = getNoteExcerpt(
		stripHTML( note.content?.rendered ),
		10
	);
	let ariaLabel: string = !! note.blockClientId
		? sprintf(
				// translators: %s: note excerpt
				__( 'Note: %s' ),
				noteExcerpt
			)
		: sprintf(
				// translators: %s: note excerpt
				__( 'Original block deleted. Note: %s' ),
				noteExcerpt
			);
	if ( isUnseen ) {
		ariaLabel = sprintf(
			// translators: %s: note label, e.g. "Note: Fix the typo".
			__( '%s, new activity' ),
			ariaLabel
		);
	}

	if ( isFloating && ( note.id as NoteId ) === 'new' ) {
		return (
			<AddNote
				key={ note.blockClientId }
				clientIds={ note.blockClientIds }
				floating={ { y: floating.y, ref: floatingRef } }
			/>
		);
	}

	return (
		<FloatingContainer
			floating={
				isFloating ? { y: floating.y, ref: floatingRef } : undefined
			}
			className={ clsx( 'editor-collab-sidebar-panel__thread', {
				'is-selected': isSelected,
				'has-focus': hasFocus,
				'is-unseen': isUnseen,
			} ) }
			id={ `note-thread-${ note.id }` }
			gap="md"
			onClick={ onSelectNote }
			onMouseEnter={ onMouseEnter }
			onMouseLeave={ onMouseLeave }
			{ ...focusOutside }
			onFocus={ onFocus }
			onKeyUp={ ( event ) => {
				if ( event.key === 'Tab' ) {
					isKeyboardTabbingRef.current = false;
				}
			} }
			onKeyDown={ withIgnoreIMEEvents( ( event ) => {
				if ( event.key === 'Tab' ) {
					isKeyboardTabbingRef.current = true;
				} else {
					onKeyDown( event );
				}
			} ) }
			tabIndex={ 0 }
			role="treeitem"
			aria-label={ ariaLabel }
			aria-expanded={ isSelected }
		>
			<WCButton
				className="editor-collab-sidebar-panel__skip-to-note"
				variant="secondary"
				size="compact"
				onClick={ () => {
					focusNoteThread(
						note.id as unknown as string,
						sidebarRef.current,
						'[role="textbox"]'
					);
				} }
			>
				{ __( 'Add new reply' ) }
			</WCButton>
			{ ! note.blockClientId && (
				<p className="editor-collab-sidebar-panel__deleted-block-notice">
					{ __( 'Original block deleted.' ) }
				</p>
			) }
			<Note
				note={ note }
				isSelected={ isSelected }
				onEditNote={ onEdit }
				onDeleteNote={ handleDelete }
				onResolve={ handleResolve }
				isThreadResolved={ isThreadResolved }
			/>
			{ showAllReplies &&
				allReplies.map( ( reply ) => (
					<Note
						key={ reply.id }
						note={ reply }
						parentNote={ note }
						isSelected={ isSelected }
						onEditNote={ onEdit }
						onDeleteNote={ handleDelete }
						isThreadResolved={ isThreadResolved }
					/>
				) ) }
			{ ! showAllReplies && restReplies.length > 0 && (
				<Stack
					direction="row"
					align="center"
					justify="space-between"
					className="editor-collab-sidebar-panel__more-reply-separator"
				>
					<WCButton
						size="compact"
						variant="tertiary"
						className={ clsx(
							'editor-collab-sidebar-panel__more-reply-button',
							{
								'has-unseen': restReplies.some( ( { id } ) =>
									unseenNoteIds.has( id )
								),
							}
						) }
						onClick={ ( event: MouseEvent ) => {
							event.stopPropagation();
							onSelectNote();
						} }
					>
						{ sprintf(
							// translators: %s: number of replies.
							_n(
								'%s more reply',
								'%s more replies',
								restReplies.length
							),
							restReplies.length as unknown as string
						) }
					</WCButton>
				</Stack>
			) }
			{ ! showAllReplies && lastReply && (
				<Note
					note={ lastReply }
					parentNote={ note }
					isSelected={ false }
					onEditNote={ onEdit }
					onDeleteNote={ handleDelete }
					isThreadResolved={ isThreadResolved }
				/>
			) }
			{ isSelected && (
				<NoteReply
					note={ note }
					onEditNote={ onEdit }
					onAddReply={ onCreate }
					onCancel={ ( event ) => {
						// Prevent the parent onClick from being triggered.
						event.stopPropagation();
						onDeselectNote();
						focusThreadOrAdjacent( note, note );
					} }
				/>
			) }
			{ !! note.blockClientId && (
				<WCButton
					className="editor-collab-sidebar-panel__skip-to-block"
					variant="secondary"
					size="compact"
					onClick={ ( event: MouseEvent ) => {
						event.stopPropagation();
						relatedBlockElement?.focus();
						// Another of the note's blocks can be selected, and an
						// unselected block can't take focus while the canvas is
						// an editing host.
						// @ts-expect-error `InitialPosition` omits `true`, which focuses the block.
						selectBlock( note.blockClientId!, true );
					} }
				>
					{ __( 'Back to block' ) }
				</WCButton>
			) }
		</FloatingContainer>
	);
}
