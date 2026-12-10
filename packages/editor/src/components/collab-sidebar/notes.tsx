import { Fragment, useContext, useEffect, useMemo } from '@wordpress/element';
import type { KeyboardEvent, RefObject } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useDebounce } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { useSelect, useDispatch } from '@wordpress/data';
import { Stack, Text } from '@wordpress/ui';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';
import { NoteThread } from './note-thread';
import { focusNoteThread } from './utils/dom';
import {
	NoteDraftsContext,
	useFloatingBoard,
	useNoteActions,
	useNoteFocus,
	usePickNote,
	type ThreadRecord,
} from './hooks';
import { AddNote } from './add-note';
import { LintThread } from './lint-thread';
import type { LintItem } from '../document-annotations';
import type { NoteId } from './utils/types';
import {
	DEFAULT_NOTES_FILTERS,
	filterNotes,
	hasActiveNotesFilters,
} from './notes-filters';
import { store as editorStore } from '../../store';

const { useBlockElement } = unlock( blockEditorPrivateApis );

export function Notes( {
	notes,
	sidebarRef,
	isFloating = false,
	filters = DEFAULT_NOTES_FILTERS,
	lintItems = [],
}: {
	notes: ThreadRecord[];
	sidebarRef: RefObject< HTMLElement | null >;
	isFloating?: boolean;
	filters?: typeof DEFAULT_NOTES_FILTERS;
	lintItems?: LintItem[];
} ) {
	const { onDiscard } = useNoteActions();
	const { selectNote } = unlock( useDispatch( editorStore ) );
	const { getSelectedNote } = unlock( useSelect( editorStore ) );
	const { selectBlock, toggleBlockHighlight } =
		useDispatch( blockEditorStore );
	const drafts = useContext( NoteDraftsContext );
	const pickNote = usePickNote( { drafts, onDiscard } );

	const { selectedBlockClientIds, orderedBlockIds } = useSelect(
		( select ) => {
			const { getSelectedBlockClientIds, getClientIdsWithDescendants } =
				select( blockEditorStore );
			return {
				selectedBlockClientIds: getSelectedBlockClientIds(),
				orderedBlockIds: getClientIdsWithDescendants(),
			};
		},
		[]
	);
	// A note added to several blocks shows at the first.
	const [ selectedBlockClientId ] = selectedBlockClientIds;
	const selectedNote = useSelect(
		( select ) => unlock( select( editorStore ) ).getSelectedNote(),
		[]
	);

	const relatedBlockElement = useBlockElement( selectedBlockClientId );

	const noteThreads = useMemo( () => {
		// In floating mode with a pending new note, splice a placeholder
		// entry at the selected block's position so the board can float it
		// alongside regular threads.
		if ( ! isFloating || selectedNote !== 'new' ) {
			return filterNotes( notes, filters, selectedNote );
		}
		const newNoteThread = {
			id: 'new',
			blockClientIds: selectedBlockClientIds,
			blockClientId: selectedBlockClientId,
			content: { rendered: '' },
		} as unknown as ThreadRecord;
		const out: ThreadRecord[] = [];
		orderedBlockIds.forEach( ( blockId ) => {
			// Blocks can carry multiple notes — surface them all.
			const threadsForBlock = notes.filter(
				( t ) => t.blockClientId === blockId
			);
			out.push( ...threadsForBlock );
			if ( blockId === selectedBlockClientId ) {
				// Place the new note placeholder after the block's existing
				// threads so the form appears alongside them.
				out.push( newNoteThread );
			}
		} );
		return out;
	}, [
		notes,
		filters,
		isFloating,
		selectedNote,
		selectedBlockClientIds,
		selectedBlockClientId,
		orderedBlockIds,
	] );

	const lintItemsById = useMemo(
		() =>
			new Map< NoteId, LintItem >(
				lintItems.map( ( item ) => [ item.id, item ] )
			),
		[ lintItems ]
	);

	// Lint findings ride in the same list as note threads so the floating
	// board lays both out against their blocks. Cast as the pending "new"
	// note above does: a board entry needs an `id` and a `blockClientId`,
	// not a whole comment record.
	const lintThreads = useMemo(
		() =>
			lintItems.map(
				( item ) =>
					( {
						...item,
						blockClientIds: [ item.blockClientId ],
					} ) as unknown as ThreadRecord
			),
		[ lintItems ]
	);

	const threads = useMemo( () => {
		// A lint finding carries no author, status or body text for a filter
		// to match, so a filtered list leaves findings out rather than
		// letting them through unfiltered.
		if ( ! lintThreads.length || hasActiveNotesFilters( filters ) ) {
			return noteThreads;
		}
		return [ ...noteThreads, ...lintThreads ];
	}, [ noteThreads, lintThreads, filters ] );

	const isFiltered = hasActiveNotesFilters( filters );
	const debouncedSpeak = useDebounce( speak, 500 );
	useEffect( () => {
		if ( ! isFiltered ) {
			debouncedSpeak.cancel();
			return;
		}
		debouncedSpeak(
			sprintf(
				/* translators: %d: Number of notes found. */
				_n( '%d note found.', '%d notes found.', threads.length ),
				threads.length
			)
		);
	}, [ isFiltered, threads.length, debouncedSpeak ] );

	const { notePositions, heights, registerThread, unregisterThread } =
		useFloatingBoard( {
			threads,
			selectedNoteId: selectedNote,
			isFloating,
			sidebarRef,
			orderedBlockIds,
		} );
	useNoteFocus( {
		sidebarRef,
		isPlaced: ! isFloating || notePositions[ selectedNote ] !== undefined,
	} );

	/*
	 * Focuses the thread, or its neighbor when the thread is leaving the list,
	 * so focus doesn't fall to the document body. `nextThread` is the thread
	 * as it will be after the change, or `null` when it's being removed. A
	 * thread the filters would hide is leaving too.
	 */
	function focusThreadOrAdjacent(
		thread: ThreadRecord,
		nextThread: ThreadRecord | null
	) {
		if ( nextThread && filterNotes( [ nextThread ], filters ).length ) {
			focusNoteThread( thread.id, sidebarRef.current );
			return;
		}

		const currentIndex = threads.findIndex( ( t ) => t.id === thread.id );
		const adjacentThread =
			threads[ currentIndex + 1 ] ?? threads[ currentIndex - 1 ];
		if ( ! adjacentThread ) {
			selectNote( undefined );
			toggleBlockHighlight( thread.blockClientId!, false );
			relatedBlockElement?.focus();
			return;
		}

		if ( getSelectedNote() === thread.id ) {
			pickNote( adjacentThread.id, adjacentThread.blockClientId );
		}
		focusNoteThread( adjacentThread.id, sidebarRef.current );
	}

	const navigate = (
		event: KeyboardEvent,
		thread: ThreadRecord,
		isSelected: boolean
	) => {
		if ( event.defaultPrevented ) {
			return;
		}

		const isSelfTarget = event.currentTarget === event.target;

		const lintItem = lintItemsById.get( thread.id );
		if ( lintItem && isSelfTarget ) {
			// A finding has no discussion to expand: Enter goes to the block
			// it reports on and Escape drops the highlight. Arrow navigation
			// between threads falls through to the shared branch below.
			if ( event.key === 'Enter' || event.key === 'ArrowRight' ) {
				if ( lintItem.blockClientId ) {
					selectBlock( lintItem.blockClientId, null );
					toggleBlockHighlight( lintItem.blockClientId, true );
				}
				return;
			}
			if ( event.key === 'Escape' ) {
				if ( lintItem.blockClientId ) {
					toggleBlockHighlight( lintItem.blockClientId, false );
				}
				return;
			}
		}

		if (
			( event.key === 'Enter' || event.key === 'ArrowRight' ) &&
			isSelfTarget &&
			! isSelected
		) {
			// Expand thread.
			pickNote( thread.id, thread.blockClientId );
		} else if (
			( ( event.key === 'Enter' || event.key === 'ArrowLeft' ) &&
				isSelfTarget &&
				isSelected ) ||
			event.key === 'Escape'
		) {
			// Collapse thread.
			selectNote( undefined );
			if ( thread.blockClientId ) {
				toggleBlockHighlight( thread.blockClientId!, false );
			}
			focusThreadOrAdjacent( thread, thread );
		} else if ( isSelfTarget ) {
			const currentIndex = threads.findIndex(
				( t ) => t.id === thread.id
			);
			const targetIndex = {
				ArrowDown: Math.min( currentIndex + 1, threads.length - 1 ),
				ArrowUp: Math.max( currentIndex - 1, 0 ),
				Home: 0,
				End: threads.length - 1,
			}[ event.key ];
			if ( targetIndex !== undefined ) {
				// The floating panel scrolls; keep the key from scrolling it too.
				event.preventDefault();
				focusNoteThread(
					threads[ targetIndex ].id,
					sidebarRef.current
				);
			}
		}
	};

	// In the "All notes" view, find where the resolved notes begin so a
	// "Resolved" divider can be rendered above them. Resolved notes (status
	// 'approved' with a still-present block) always sort after the active
	// ones, so the first match marks the boundary. The floating view only
	// lists unresolved notes, so it needs no divider. Neither does a list
	// filtered by status, where orphaned notes would land above it.
	const firstResolvedIndex =
		isFloating || filters.status !== 'all'
			? -1
			: threads.findIndex(
					( thread ) =>
						thread.status === 'approved' && !! thread.blockClientId
				);
	const isAddingNote =
		! isFloating && selectedNote === 'new' && !! selectedBlockClientId;

	const showNoResults = isFiltered && ! isAddingNote && ! threads.length;
	const expandReplies = filters.search.trim() !== '';

	return (
		<>
			{ showNoResults && (
				<Text
					className="editor-collab-sidebar-panel__no-results"
					render={ <p /> }
				>
					{ __( 'No notes found.' ) }
				</Text>
			) }
			<Stack
				className="editor-collab-sidebar-panel"
				role="tree"
				direction="column"
				gap="md"
				justify="flex-start"
				ref={ ( node ) => {
					// Sometimes previous sidebar unmounts after the new one mounts.
					// This ensures we always have the latest reference.
					if ( node ) {
						sidebarRef.current = node;
					}
				} }
				aria-label={
					isFloating ? __( 'Unresolved notes' ) : __( 'All notes' )
				}
			>
				{ isAddingNote && (
					<AddNote
						key={ selectedBlockClientId }
						clientIds={ selectedBlockClientIds }
					/>
				) }
				{ threads.map( ( thread, index ) => {
					const lintItem = lintItemsById.get( thread.id );
					const floating = isFloating
						? {
								y: notePositions[ thread.id ],
								height: heights[ thread.id ],
								registerThread,
								unregisterThread,
							}
						: undefined;
					return (
						<Fragment key={ thread.id }>
							{ index === firstResolvedIndex && (
								<Stack
									direction="row"
									align="center"
									justify="center"
									gap="sm"
									className="editor-collab-sidebar-panel__status-separator"
								>
									<Text variant="heading-sm" render={ <p /> }>
										{ __( 'Resolved' ) }
									</Text>
								</Stack>
							) }
							{ lintItem ? (
								<LintThread
									item={ lintItem }
									// A finding is never the selected note;
									// it reads as current while you're on
									// the block it reports on.
									isSelected={
										!! lintItem.blockClientId &&
										lintItem.blockClientId ===
											selectedBlockClientId
									}
									floating={ floating }
									onKeyDown={ ( event ) =>
										navigate( event, thread, false )
									}
								/>
							) : (
								<NoteThread
									note={ thread }
									focusThreadOrAdjacent={
										focusThreadOrAdjacent
									}
									isSelected={ selectedNote === thread.id }
									expandReplies={ expandReplies }
									sidebarRef={ sidebarRef }
									floating={ floating }
									onKeyDown={ ( event ) =>
										navigate(
											event,
											thread,
											selectedNote === thread.id
										)
									}
								/>
							) }
						</Fragment>
					);
				} ) }
			</Stack>
		</>
	);
}
