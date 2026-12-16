import { speak } from '@wordpress/a11y';
import { __ } from '@wordpress/i18n';
import {
	createContext,
	useContext,
	useState,
	useEffect,
	useLayoutEffect,
	useMemo,
	useSyncExternalStore,
} from '@wordpress/element';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { useEvent } from '@wordpress/compose';
import { getBlockType } from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import { useEntityRecords, store as coreStore } from '@wordpress/core-data';
import type { Comment } from '@wordpress/core-data';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { decodeEntities } from '@wordpress/html-entities';
import { store as interfaceStore } from '@wordpress/interface';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as editorStore } from '../../store';
import {
	ALL_NOTES_SIDEBAR,
	NOTES_LAST_SEEN_LIMIT,
	NOTES_LAST_SEEN_PREFERENCE,
} from './constants';
import { unlock } from '../../lock-unlock';
import { createBoardStore } from './board-store';
import {
	getNoteIdsFromMetadata,
	addNoteIdToMetadata,
	removeNoteIdFromMetadata,
	type NoteMetadata,
} from './utils/metadata';
import { getTextAttributeKey, toRecord } from './utils/rich-text';
import {
	findNoteInBlock,
	getBlockLevelClientIds,
	getInlineMarkerStart,
	getNoteRanges,
	removeInlineNote,
	wrapInlineNote,
} from './utils/note-anchor';
import {
	getCaretChange,
	getNoteAtCaret,
	hasBlockDraft,
	pickNoteForCaret,
} from './utils/note-selection';
import { focusNoteThread } from './utils/dom';
import { getThreadLayout } from './utils/layout';
import {
	getNotesSeenUpTo,
	getUnseenNoteIds,
	setNotesLastSeen,
} from './utils/unseen';
import type {
	BlockAttributes,
	BlockSelection,
	NoteAnchor,
	NoteId,
} from './utils/types';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

const EMPTY_ARRAY: never[] = [];

export interface ThreadRecord extends Omit< Comment< 'edit' >, 'status' > {
	status: string;
	reply: ThreadRecord[];
	blockClientIds: string[];
	blockClientId: string | null;
	_links?: Record< string, unknown >;
}

/**
 * Unsent note drafts, keyed by block client ID for new notes and note ID for replies.
 */
export const NoteDraftsContext = createContext< Map< NoteId, string > >(
	new Map()
);

/**
 * `useState` pair holding the notes and replies flagged as new this editor session.
 */
export type FlaggedNotesState = [
	Set< NoteId >,
	Dispatch< SetStateAction< Set< NoteId > > >,
];

/**
 * The notes and replies flagged as new for this editor session, and a way to unflag a thread's.
 */
export const UnseenNotesContext = createContext< {
	unseenNoteIds: Set< NoteId >;
	markNoteSeen: ( noteId: NoteId ) => void;
} >( {
	unseenNoteIds: new Set(),
	markNoteSeen: () => {},
} );

// The ids of a thread's first note and its replies.
function getThreadNoteIds( thread: ThreadRecord ): NoteId[] {
	return [ thread, ...( thread.reply ?? [] ) ].map( ( note ) => note.id );
}

export function useNoteThreads( postId: number | string | null | undefined ) {
	const queryArgs = {
		post: postId,
		type: 'note',
		status: 'all',
		per_page: -1,
	};

	const { records: threads } = useEntityRecords< Comment< 'edit' > >(
		'root',
		'comment',
		queryArgs,
		{ enabled: !! postId && typeof postId === 'number' }
	);

	const { getBlockAttributes } = useSelect( blockEditorStore );
	const hasThreads = !! threads?.length;

	/*
	 * Flat `[ clientId, noteId, clientId, noteId, ... ]` pairs, in document
	 * order, for blocks with notes. `useSelect` compares arrays by position
	 * (objects by key), so moving a block with notes changes the result.
	 * Pairs stay flat because nested arrays would never compare equal, and
	 * the raw `noteId` keeps its store reference until the notes change.
	 */
	const blockNotes = useSelect(
		( select ) => {
			if ( ! hasThreads ) {
				return EMPTY_ARRAY;
			}

			const {
				getClientIdsWithDescendants,
				getBlockAttributes: selectBlockAttributes,
			} = select( blockEditorStore );

			const pairs: Array< string | unknown > = [];
			for ( const clientId of getClientIdsWithDescendants() ) {
				const noteId =
					selectBlockAttributes( clientId )?.metadata?.noteId;
				if ( noteId !== undefined ) {
					pairs.push( clientId, noteId );
				}
			}
			return pairs;
		},
		[ hasThreads ]
	);

	// Process notes to build the tree structure.
	const { notes, unresolvedNotes } = useMemo( () => {
		if ( ! threads || threads.length === 0 ) {
			return { notes: [], unresolvedNotes: [] };
		}

		/*
		 * Single pass over blockNotes builds the forward map and reverse lookup
		 * together. getNoteIdsFromMetadata returns numeric ids, matching the
		 * types returned by the comments REST endpoint.
		 */
		const blocksWithNotes: Record< string, number[] > = {};
		// Duplicating or splitting a block copies its notes, so a note can
		// belong to several blocks.
		const clientIdsByNoteId = new Map< number, string[] >();
		for ( let i = 0; i < blockNotes.length; i += 2 ) {
			const clientId = blockNotes[ i ] as string;
			const noteIds = getNoteIdsFromMetadata( {
				noteId: blockNotes[ i + 1 ],
			} );
			if ( noteIds.length === 0 ) {
				continue;
			}
			blocksWithNotes[ clientId ] = noteIds;
			for ( const noteId of noteIds ) {
				if ( ! clientIdsByNoteId.has( noteId ) ) {
					clientIdsByNoteId.set( noteId, [] );
				}
				clientIdsByNoteId.get( noteId )!.push( clientId );
			}
		}

		// Materialize threads; collect roots; replies linked in a second pass
		// via unshift to invert order (matches prior reverse semantics).
		const threadsById = new Map< number, ThreadRecord >();
		const rootThreads: ThreadRecord[] = [];
		for ( const item of threads ) {
			const blockClientIds =
				( item.parent === 0 && clientIdsByNoteId.get( item.id ) ) || [];
			const thread: ThreadRecord = {
				...item,
				reply: [],
				blockClientIds,
				blockClientId: blockClientIds[ 0 ] ?? null,
			};
			threadsById.set( item.id, thread );
			if ( item.parent === 0 ) {
				rootThreads.push( thread );
			}
		}
		for ( const item of threads ) {
			if ( item.parent !== 0 ) {
				threadsById
					.get( item.parent )
					?.reply.unshift( threadsById.get( item.id )! );
			}
		}

		if ( rootThreads.length === 0 ) {
			return { notes: [], unresolvedNotes: [] };
		}

		// Order within a block: block-level notes (no inline anchor) come
		// first as the "overall comment", then inline notes ascending by
		// marker start offset. Ties (rare; two markers at the same offset)
		// fall back to creation order via thread id. Blocks themselves are
		// already iterated in document order above.
		const unresolved: ThreadRecord[] = [];
		const resolved: ThreadRecord[] = [];
		for ( const [ clientId, noteIds ] of Object.entries(
			blocksWithNotes
		) ) {
			const attributes = getBlockAttributes( clientId );
			const orderedThreads = noteIds
				.map( ( noteId ) => {
					const thread = threadsById.get( noteId );
					if ( ! thread || thread.blockClientId !== clientId ) {
						return null;
					}
					return {
						thread,
						start: getInlineMarkerStart( thread, attributes ),
					};
				} )
				.filter(
					(
						entry
					): entry is { thread: ThreadRecord; start: number } =>
						Boolean( entry )
				)
				.sort( ( a, b ) => {
					if ( a.start !== b.start ) {
						return a.start - b.start;
					}
					return a.thread.id - b.thread.id;
				} );
			for ( const { thread } of orderedThreads ) {
				if ( thread.status === 'hold' ) {
					unresolved.push( thread );
				} else if ( thread.status === 'approved' ) {
					resolved.push( thread );
				}
			}
		}

		// Orphans: root threads without a linked block. They stay with the
		// active notes (above the "Resolved" separator) since they may still
		// need attention even though their associated block is gone.
		const orphans = rootThreads.filter(
			( thread ) => ! thread.blockClientId
		);

		return {
			notes: [ ...unresolved, ...orphans, ...resolved ],
			unresolvedNotes: unresolved,
		};
	}, [ blockNotes, threads, getBlockAttributes ] );

	return {
		notes,
		unresolvedNotes,
	};
}

/**
 * Returns the notes and replies by others in open threads that the current
 * user has not read, and a callback that marks a thread as read.
 *
 * They stay flagged for the session until their thread is read. The persisted "last seen"
 * `date_gmt` only advances past notes the user was shown.
 *
 * @param options
 * @param options.postId       Post the notes belong to.
 * @param options.notes        Every note thread loaded for the post.
 * @param options.flaggedNotes `useState` pair holding the flagged note ids.
 * @return Value for `UnseenNotesContext`.
 */
export function useUnseenNotes( {
	postId,
	notes,
	flaggedNotes,
}: {
	postId: number;
	notes: ThreadRecord[];
	flaggedNotes: FlaggedNotesState;
} ) {
	const [ flaggedNoteIds, setFlaggedNoteIds ] = flaggedNotes;
	const { set: setPreference } = useDispatch( preferencesStore );

	const { lastSeenByPost, currentUserId, isAllNotesOpen } = useSelect(
		( select ) => ( {
			lastSeenByPost: select( preferencesStore ).get(
				'core',
				NOTES_LAST_SEEN_PREFERENCE
			),
			currentUserId: select( coreStore ).getCurrentUser()?.id,
			isAllNotesOpen:
				select( interfaceStore ).getActiveComplementaryArea(
					'core'
				) === ALL_NOTES_SIDEBAR,
		} ),
		[]
	);
	const lastSeen = lastSeenByPost?.[ postId ];

	// Not `unresolvedNotes`, which drops threads whose block was deleted.
	const openNotes = useMemo(
		() => notes.filter( ( thread ) => thread.status === 'hold' ),
		[ notes ]
	);
	const unseenIds = useMemo(
		() => getUnseenNoteIds( openNotes, lastSeen, currentUserId ),
		[ openNotes, lastSeen, currentUserId ]
	);

	// Flags the unseen notes before `lastSeen` advances past them.
	useEffect( () => {
		setFlaggedNoteIds( ( current ) =>
			unseenIds.every( ( id ) => current.has( id ) )
				? current
				: new Set( [ ...current, ...unseenIds ] )
		);
	}, [ unseenIds, setFlaggedNoteIds ] );

	// Filtered to open threads, so a resolved or deleted one loses its flag.
	const unseenNoteIds = useMemo(
		() =>
			new Set(
				openNotes
					.flatMap( getThreadNoteIds )
					.filter( ( id ) => flaggedNoteIds.has( id ) )
			),
		[ openNotes, flaggedNoteIds ]
	);

	const recordSeen = useEvent( ( timestamp?: string ) => {
		if ( ! postId || ! timestamp || lastSeen >= timestamp ) {
			return;
		}
		setPreference(
			'core',
			NOTES_LAST_SEEN_PREFERENCE,
			setNotesLastSeen(
				lastSeenByPost,
				postId,
				timestamp,
				NOTES_LAST_SEEN_LIMIT
			)
		);
	} );

	const markNoteSeen = useEvent( ( threadId: NoteId ) => {
		const thread = notes.find( ( { id } ) => id === threadId );
		const readIds = thread ? getThreadNoteIds( thread ) : [];
		if ( ! readIds.some( ( id ) => flaggedNoteIds.has( id ) ) ) {
			return;
		}
		const unreadIds = new Set( flaggedNoteIds );
		readIds.forEach( ( id ) => unreadIds.delete( id ) );
		setFlaggedNoteIds( unreadIds );
		recordSeen( getNotesSeenUpTo( notes, unreadIds, lastSeen ) );
	} );

	// "All notes" shows every thread, so opening it sees every note.
	useEffect( () => {
		if ( isAllNotesOpen ) {
			recordSeen( getNotesSeenUpTo( notes ) );
		}
	}, [ isAllNotesOpen, notes, recordSeen ] );

	return useMemo(
		() => ( { unseenNoteIds, markNoteSeen } ),
		[ unseenNoteIds, markNoteSeen ]
	);
}

export function useNoteActions() {
	const { createNotice } = useDispatch( noticesStore );
	const { saveEntityRecord, deleteEntityRecord } = useDispatch( coreStore );
	const { getCurrentPostId } = useSelect( editorStore );
	const {
		getBlockAttributes,
		getBlockCount,
		getBlockName,
		getSelectedBlockClientIds,
		getSelectionStart,
		getSelectionEnd,
		__unstableIsFullySelected: isFullySelected,
		__unstableIsSelectionCollapsed: isSelectionCollapsed,
	} = useSelect( blockEditorStore );
	const {
		updateBlockAttributes,
		__unstableMarkNextChangeAsNotPersistent,
		__unstableMarkLastChangeAsPersistent,
	} = useDispatch( blockEditorStore );

	// Splitting and merging store rich text as an HTML string, but the
	// marker helpers only write rich text data.
	const getNoteAttributes = (
		clientId: string
	): BlockAttributes | null | undefined => {
		const attributes = getBlockAttributes( clientId );
		if ( ! attributes ) {
			return attributes;
		}
		const schema = getBlockType( getBlockName( clientId )! )?.attributes;
		return Object.fromEntries(
			Object.entries( attributes ).map( ( [ key, value ] ) => [
				key,
				typeof value === 'string' &&
				schema?.[ key ]?.type === 'rich-text'
					? RichTextData.fromHTMLString( value )
					: value,
			] )
		);
	};

	const onError = ( error: unknown ) => {
		const err = error as { message?: string; code?: string };
		const errorMessage =
			err.message && err.code !== 'unknown_error'
				? decodeEntities( err.message )
				: __( 'An error occurred while performing an update.' );
		createNotice( 'error', errorMessage, {
			type: 'snackbar',
			isDismissible: true,
		} );
	};

	/*
	 * Update a note's anchor without an undo step, since undo can't bring the
	 * note back with it. The last call flags the post as changed, so "Save
	 * draft" turns on.
	 */
	const updateNoteAnchor = (
		clientIds: string | string[],
		attributes: Record< string, unknown >,
		options?: { uniqueByBlock?: boolean }
	) => {
		__unstableMarkNextChangeAsNotPersistent( { history: 'ignore' } );
		updateBlockAttributes( clientIds, attributes, options );
		__unstableMarkLastChangeAsPersistent();
	};

	const updateNoteAnchors = (
		clientIds: Iterable< string >,
		getNewAttributes: (
			attributes: BlockAttributes,
			clientId: string
		) => BlockAttributes | null | undefined
	) => {
		const attributesByClientId: Record< string, BlockAttributes > = {};
		for ( const clientId of clientIds ) {
			const attributes = getNoteAttributes( clientId );
			if ( ! attributes ) {
				continue;
			}
			const newAttributes = getNewAttributes( attributes, clientId );
			if ( newAttributes && Object.keys( newAttributes ).length > 0 ) {
				attributesByClientId[ clientId ] = newAttributes;
			}
		}
		const updatedClientIds = Object.keys( attributesByClientId );
		if ( updatedClientIds.length > 0 ) {
			updateNoteAnchor( updatedClientIds, attributesByClientId, {
				uniqueByBlock: true,
			} );
		}
	};

	const removeNoteMarker = ( clientIds: string[], noteId: NoteId ) =>
		updateNoteAnchors( clientIds, ( attributes ) => {
			const removed = removeInlineNote( attributes, noteId );
			return removed && { [ removed.attributeKey ]: removed.value };
		} );

	// A caret or whole blocks select no text.
	const getSelectedNoteRanges = ( clientIds: string[] ) =>
		isFullySelected() || isSelectionCollapsed()
			? new Map< string, NoteAnchor >()
			: getNoteRanges( {
					blocks: clientIds.map( ( clientId ) => ( {
						clientId,
						attributes: getNoteAttributes( clientId ),
						attributeKey: getTextAttributeKey(
							clientId,
							getBlockName,
							getBlockCount
						),
					} ) ),
					selectionStart:
						getSelectionStart() as Required< BlockSelection >,
					selectionEnd:
						getSelectionEnd() as Required< BlockSelection >,
				} );

	// A text block the selection gives no text, like the block a selection
	// starts at the end of, isn't part of a new note, unless no block has any:
	// the note then takes them all as whole blocks.
	const getNoteClientIds = () => {
		const clientIds = getSelectedBlockClientIds();
		const ranges = getSelectedNoteRanges( clientIds );
		const textClientIds = clientIds.filter( ( clientId ) => {
			const range = ranges.get( clientId );
			return ! range || range.start < range.end;
		} );
		return textClientIds.length ? textClientIds : clientIds;
	};

	// The draft marker (id `new`) wraps the text an unsent note is about, so
	// the anchor follows edits until the note is sent.
	const onDiscard = ( clientIds: string[] ) =>
		removeNoteMarker( clientIds, 'new' );

	// Starting again from another selection moves the marker. A caret or the
	// whole block keeps it, so a block's unsent draft keeps its text; across
	// blocks, a marker left by one block's draft isn't this note's.
	const onStart = ( clientIds: string[] ) => {
		const selectedClientIds = getSelectedBlockClientIds();
		if (
			clientIds[ 0 ] !== selectedClientIds[ 0 ] ||
			clientIds.length !== selectedClientIds.length
		) {
			return;
		}
		const ranges = getSelectedNoteRanges( clientIds );
		if ( ! ranges.size && clientIds.length === 1 ) {
			return;
		}
		updateNoteAnchors( clientIds, ( attributes, clientId ) => {
			const newAttributes: BlockAttributes = {};
			const removed = removeInlineNote( attributes, 'new' );
			if ( removed ) {
				newAttributes[ removed.attributeKey ] = removed.value;
			}
			const range = ranges.get( clientId );
			const bindings = (
				attributes.metadata as
					{ bindings?: Record< string, unknown > } | undefined
			 )?.bindings;
			// Selection offsets are in the bound value, not the stored one.
			if (
				range &&
				! bindings?.[ range.attributeKey ] &&
				! bindings?.__default
			) {
				const { attributeKey, start, end } = range;
				const value =
					newAttributes[ attributeKey ] ?? attributes[ attributeKey ];
				const wrapped =
					start < end && wrapInlineNote( value, 'new', start, end );
				if ( wrapped ) {
					newAttributes[ attributeKey ] = wrapped;
				}
			}
			return newAttributes;
		} );
	};

	const onCreate = async ( {
		content,
		parent,
	}: {
		content: string;
		parent?: number;
	} ) => {
		try {
			// Capture the target blocks *before* the async save: selection may
			// shift during the round-trip, attaching the note to the wrong block.
			const clientIds = ! parent ? getNoteClientIds() : [];

			const savedRecord = ( await saveEntityRecord(
				'root',
				'comment',
				{
					post: getCurrentPostId(),
					content,
					status: 'hold',
					type: 'note',
					parent: parent || 0,
				},
				{ throwOnError: true }
			) ) as Comment< 'edit' > | undefined;

			/*
			 * If it's a top-level note, update the block attributes with the
			 * note id. Collaborators can do this at the same time, because
			 * `hooks/note-sync.ts` declares the note ids as a list of
			 * unique items for real-time collaboration.
			 */
			if ( ! parent && savedRecord?.id ) {
				updateNoteAnchors( clientIds, ( attributes ) => {
					const newAttributes: BlockAttributes = {
						metadata: cleanEmptyObject(
							addNoteIdToMetadata(
								attributes.metadata as NoteMetadata | undefined,
								savedRecord.id
							)
						),
					};

					// Inline path: the draft marker becomes the note's marker.
					const draft = removeInlineNote( attributes, 'new' );
					if ( draft ) {
						newAttributes[ draft.attributeKey ] = wrapInlineNote(
							draft.value,
							savedRecord.id,
							draft.start,
							draft.end
						);
					}
					return newAttributes;
				} );
			}

			createNotice(
				'info',
				parent ? __( 'Reply added.' ) : __( 'Note added.' ),
				{
					type: 'snackbar',
					isDismissible: true,
				}
			);
			return savedRecord;
		} catch ( error ) {
			onError( error );
			return undefined;
		}
	};

	const onEdit = async (
		note: { id: number; blockClientIds: string[] },
		{ content, status }: { content?: string; status?: string }
	) => {
		const { id } = note;
		try {
			// For resolution or reopen actions, create a new note with metadata.
			if ( status === 'approved' || status === 'hold' ) {
				// First, update the thread status.
				await saveEntityRecord(
					'root',
					'comment',
					{
						id,
						status,
					},
					{
						throwOnError: true,
					}
				);

				// Then create a new note with the metadata.
				const newNoteData = {
					post: getCurrentPostId(),
					content: content || '', // Empty content for resolve, content for reopen.
					type: 'note',
					status,
					parent: id,
					meta: {
						_wp_note_status:
							status === 'approved' ? 'resolved' : 'reopen',
					},
				};

				const savedRecord = await saveEntityRecord(
					'root',
					'comment',
					newNoteData,
					{
						throwOnError: true,
					}
				);

				// Resolving a note drops its inline highlight: strip the marker
				// so the note falls back to a block-level note in the content.
				if ( status === 'approved' ) {
					removeNoteMarker( note.blockClientIds, id );
				}

				// The note visibly updates in place, so there is no snackbar,
				// but screen reader users still need the confirmation.
				speak(
					status === 'approved'
						? __( 'Note marked as resolved.' )
						: __( 'Note reopened.' )
				);

				return savedRecord;
			}

			const updateData = {
				id,
				content,
				status,
			};

			const savedRecord = await saveEntityRecord(
				'root',
				'comment',
				updateData,
				{
					throwOnError: true,
				}
			);

			createNotice( 'info', __( 'Note updated.' ), {
				type: 'snackbar',
				isDismissible: true,
			} );

			return savedRecord;
		} catch ( error ) {
			onError( error );
			return undefined;
		}
	};

	const restoreNote = async (
		noteId: number,
		anchors: Map< string, ( NoteAnchor & { text: string } ) | null >
	) => {
		try {
			// Untrash first, so a failure doesn't leave an anchor without a note.
			await saveEntityRecord(
				'root',
				'comment',
				{ id: noteId, status: 'untrash' },
				{ throwOnError: true }
			);

			// No anchors (a reply or an orphan), or their blocks are gone:
			// the note comes back on its own.
			updateNoteAnchors( anchors.keys(), ( attributes, clientId ) => {
				const newAttributes: BlockAttributes = {};
				// The editor's undo may have brought the anchor back already.
				if (
					! getNoteIdsFromMetadata(
						attributes.metadata as NoteMetadata | undefined
					).includes( noteId )
				) {
					newAttributes.metadata = addNoteIdToMetadata(
						attributes.metadata as NoteMetadata | undefined,
						noteId
					);
				}
				const inline = anchors.get( clientId );
				const value = inline && attributes[ inline.attributeKey ];
				// Re-wrap only text that hasn't changed since the delete;
				// otherwise the note comes back as a block-level note.
				if (
					inline &&
					! findNoteInBlock( attributes, noteId ) &&
					toRecord( value ).text.slice( inline.start, inline.end ) ===
						inline.text
				) {
					const wrapped = wrapInlineNote(
						value,
						noteId,
						inline.start,
						inline.end
					);
					if ( wrapped ) {
						newAttributes[ inline.attributeKey ] = wrapped;
					}
				}
				return newAttributes;
			} );

			createNotice( 'info', __( 'Note restored.' ), {
				type: 'snackbar',
				isDismissible: true,
			} );
		} catch ( error ) {
			onError( error );
		}
	};

	const onDelete = async ( note: ThreadRecord ) => {
		try {
			// Without the trash, the note can only be deleted permanently,
			// and there's nothing for Undo to bring back.
			const canMoveToTrash = !! note._links?.[ 'wp:action-trash' ];
			await deleteEntityRecord(
				'root',
				'comment',
				note.id,
				canMoveToTrash ? undefined : { force: true },
				{ throwOnError: true }
			);

			// What Undo needs to re-attach the note to its blocks.
			const anchors = new Map<
				string,
				( NoteAnchor & { text: string } ) | null
			>();
			updateNoteAnchors(
				note.blockClientIds,
				( attributes, clientId ) => {
					if (
						! getNoteIdsFromMetadata(
							attributes.metadata as NoteMetadata | undefined
						).includes( note.id )
					) {
						return null;
					}
					const newAttributes: BlockAttributes = {
						metadata: cleanEmptyObject(
							removeNoteIdFromMetadata(
								attributes.metadata as NoteMetadata | undefined,
								note.id
							)
						),
					};
					// Strip the inline marker too (if any) so the deleted note's
					// highlight doesn't linger in the content.
					let inline: ( NoteAnchor & { text: string } ) | null = null;
					const removed = removeInlineNote( attributes, note.id );
					if ( removed ) {
						const { value, ...anchor } = removed;
						newAttributes[ anchor.attributeKey ] = value;
						inline = anchor;
					}
					anchors.set( clientId, inline );
					return newAttributes;
				}
			);

			createNotice( 'info', __( 'Note deleted.' ), {
				type: 'snackbar',
				isDismissible: true,
				actions: canMoveToTrash
					? [
							{
								label: __( 'Undo' ),
								onClick: () => restoreNote( note.id, anchors ),
							},
						]
					: [],
			} );

			return true;
		} catch ( error ) {
			onError( error );
			return undefined;
		}
	};

	return { onStart, onDiscard, onCreate, onEdit, onDelete };
}

/**
 * Keeps a note form's unsent content, so it survives the form unmounting.
 *
 * @param key The block client ID for a new note, or the note ID for a reply.
 * @return The draft stored when the form mounted, its setter, and a check for a stored draft.
 */
export function useNoteDraft( key: NoteId ) {
	const drafts = useContext( NoteDraftsContext );
	const [ initialValue ] = useState( () => drafts.get( key ) ?? '' );
	const setDraft = ( content: string ) => {
		if ( content ) {
			drafts.set( key, content );
		} else {
			drafts.delete( key );
		}
	};
	const hasDraft = () => drafts.has( key );
	return { initialValue, setDraft, hasDraft };
}

interface CaretChange {
	clientIds: string[];
	previousClientIds: string[];
	isBlockChange: boolean;
	attributes: BlockAttributes | null | undefined;
	noteAtCaret: NoteId | undefined | null;
}

/**
 * Calls back when the caret moves, see `getCaretChange`. A store
 * subscription, not `useSelect`: nothing renders from it.
 *
 * @param onChange Receives `{ clientIds, previousClientIds, isBlockChange, attributes, noteAtCaret }`; `attributes` only while one block is selected.
 */
function useCaretChange( onChange: ( caret: CaretChange ) => void ) {
	const registry = useRegistry();
	const handleChange = useEvent( onChange );
	useEffect( () => {
		const {
			getBlockAttributes,
			getSelectedBlockClientIds,
			getSelectionStart,
			getSelectionEnd,
		} = registry.select( blockEditorStore );
		const getSnapshot = () => {
			const clientIds = getSelectedBlockClientIds();
			return {
				clientIds,
				// The caret rules read one block's markers.
				attributes:
					clientIds.length === 1
						? getBlockAttributes( clientIds[ 0 ] )
						: undefined,
				selectionStart: getSelectionStart() as BlockSelection,
				selectionEnd: getSelectionEnd() as BlockSelection,
			};
		};
		let snapshot = getSnapshot();
		return registry.subscribe( () => {
			const previous = snapshot;
			snapshot = getSnapshot();
			const change = getCaretChange( previous, snapshot );
			if ( ! change ) {
				return;
			}
			const { clientIds, attributes, selectionStart, selectionEnd } =
				snapshot;
			handleChange( {
				clientIds,
				previousClientIds: previous.clientIds,
				isBlockChange: change.isBlockChange,
				attributes,
				noteAtCaret: getNoteAtCaret(
					attributes,
					selectionStart,
					selectionEnd
				),
			} );
		}, blockEditorStore );
	}, [ registry, handleChange ] );
}

/**
 * Syncs the selected note with the caret; see "Note selection" in the README.
 *
 * @param props
 * @param props.notes     Threads shown in the sidebar.
 * @param props.drafts    Unsent note drafts, see `NoteDraftsContext`.
 * @param props.onDiscard Drops the draft marker of a form's blocks.
 */
export function useNoteSelection( {
	notes,
	drafts,
	onDiscard,
}: {
	notes: ThreadRecord[];
	drafts: Map< NoteId, string >;
	onDiscard: ( clientIds: string[] ) => void;
} ) {
	const { getBlockAttributes, getBlockCount, getBlockName } =
		useSelect( blockEditorStore );
	const { getSelectedNote } = unlock( useSelect( editorStore ) );
	const { selectNote } = unlock( useDispatch( editorStore ) );

	useCaretChange( ( caret ) => {
		const selectedNoteId = getSelectedNote();
		// Duplicating or splitting selects the new block before `notes`
		// re-renders with it, so read the block's notes from the store and
		// count it among each note's blocks.
		const [ clientId ] = caret.clientIds;
		const blockNoteIds = getNoteIdsFromMetadata(
			caret.attributes?.metadata as NoteMetadata | undefined
		);
		const isTextBlock = ( id: string ) =>
			!! getTextAttributeKey( id, getBlockName, getBlockCount );
		const noteId = pickNoteForCaret( {
			...caret,
			blockThreads: notes.filter(
				( thread ) =>
					blockNoteIds.includes( thread.id ) &&
					getBlockLevelClientIds(
						thread.id,
						[ ...thread.blockClientIds, clientId ],
						getBlockAttributes,
						isTextBlock
					).includes( clientId )
			),
			hasDraft: hasBlockDraft(
				drafts as Map< string, unknown >,
				caret.clientIds
			),
			selectedNoteId,
		} );

		// Leaving an empty new note form strips its draft marker.
		const isLeavingForm =
			selectedNoteId === 'new' &&
			( caret.isBlockChange || noteId !== 'new' );
		if (
			isLeavingForm &&
			! hasBlockDraft(
				drafts as Map< string, unknown >,
				caret.previousClientIds
			)
		) {
			onDiscard( caret.previousClientIds );
		}

		if ( noteId !== selectedNoteId ) {
			selectNote( noteId );
		}
	} );
}

/**
 * Selects a note from an explicit action. Selects its block first, so the
 * caret events for the block change run before the note is set.
 *
 * @param props
 * @param props.drafts    Unsent note drafts, see `NoteDraftsContext`.
 * @param props.onDiscard Drops the draft marker of a form's blocks.
 *
 * @return Picks a note, see `selectNote` for the options.
 */
export function usePickNote( {
	drafts,
	onDiscard,
}: {
	drafts: Map< NoteId, string >;
	onDiscard: ( clientIds: string[] ) => void;
} ) {
	const { getSelectedBlockClientIds } = useSelect( blockEditorStore );
	const { getSelectedNote } = unlock( useSelect( editorStore ) );
	const { selectBlock, toggleBlockHighlight } =
		useDispatch( blockEditorStore );
	const { selectNote } = unlock( useDispatch( editorStore ) );
	return (
		noteId: NoteId,
		clientId?: string | null,
		options?: { focus?: boolean }
	) => {
		const formClientIds = getSelectedBlockClientIds();
		if ( clientId ) {
			// A new note keeps the blocks it's added to selected.
			if ( noteId !== 'new' || ! formClientIds.includes( clientId ) ) {
				// `null`: don't move focus to the block.
				selectBlock( clientId, null );
			}
			toggleBlockHighlight( clientId, true );
		}

		// No caret event strips the marker here, and the form unmounts before its focus-out runs.
		if (
			getSelectedNote() === 'new' &&
			noteId !== 'new' &&
			! hasBlockDraft( drafts as Map< string, unknown >, formClientIds )
		) {
			onDiscard( formClientIds );
		}
		selectNote( noteId, options );
	};
}

/**
 * Focuses the selected note's thread when the selection asks for it. Lives
 * with the threads' DOM: the sidebar ref is only set once they render.
 *
 * @param props
 * @param props.sidebarRef Ref to the sidebar element.
 * @param props.isPlaced   Whether the selected thread is positioned; focusing it earlier scrolls the canvas to the top.
 */
export function useNoteFocus( {
	sidebarRef,
	isPlaced,
}: {
	sidebarRef: RefObject< HTMLElement | null >;
	isPlaced: boolean;
} ) {
	const { selectNote } = unlock( useDispatch( editorStore ) );
	const { selectedNote, noteFocused } = useSelect( ( select ) => {
		const { getSelectedNote, isNoteFocused } = unlock(
			select( editorStore )
		);
		return {
			selectedNote: getSelectedNote(),
			noteFocused: isNoteFocused(),
		};
	}, [] );

	useEffect( () => {
		if ( ! noteFocused || ! selectedNote || ! isPlaced ) {
			return;
		}
		focusNoteThread(
			selectedNote,
			sidebarRef.current,
			selectedNote === 'new' ? '[role="textbox"]' : undefined
		);
		// Re-select without the flag so the focus happens once.
		selectNote( selectedNote );
	}, [ noteFocused, selectedNote, isPlaced, selectNote, sidebarRef ] );
}

const subscribeNoop = () => () => {};

/**
 * Extends the canvas past the lowest thread, or a short post can't scroll it
 * into view. The canvas margin's CSS applies the property as the root's
 * `min-height` (see `getCanvasMarginCSS`), so the room goes away with the
 * margin. Keyed on the canvas, since a new document starts without it.
 *
 * @param props
 * @param props.canvas        Canvas scroll container.
 * @param props.contentHeight Content height that fits every thread.
 * @param props.isFloating    Whether the notes float over the canvas.
 */
function useCanvasRoom( {
	canvas,
	contentHeight,
	isFloating,
}: {
	canvas: Element | null | undefined;
	contentHeight: number;
	isFloating: boolean;
} ) {
	useLayoutEffect( () => {
		if ( ! isFloating || ! canvas || ! contentHeight ) {
			return;
		}
		// On the root element, where the margin's rule reads it, whichever
		// element scrolls.
		const root = canvas.ownerDocument.documentElement;
		root.style.setProperty(
			'--wp-editor-canvas-min-height',
			`${ contentHeight }px`
		);
		return () => {
			root.style.removeProperty( '--wp-editor-canvas-min-height' );
		};
	}, [ isFloating, canvas, contentHeight ] );
}

/**
 * Mirrors the floating panel's scroll position with the canvas's. The panel
 * is a real scroller with the canvas's scroll range, and notes are positioned
 * in canvas content-space, so the panel's own scroll moves them with the
 * canvas, and wheel, keys, focus and `scrollIntoView()` all work natively.
 *
 * @param props
 * @param props.sidebarRef Ref to the floating panel.
 * @param props.canvas     Canvas scroll container.
 * @param props.isFloating Whether the notes float over the canvas.
 */
function useMirroredScroll( {
	sidebarRef,
	canvas,
	isFloating,
}: {
	sidebarRef: RefObject< HTMLElement | null >;
	canvas: Element | null | undefined;
	isFloating: boolean;
} ) {
	useLayoutEffect( () => {
		const panel = sidebarRef?.current;
		if ( ! isFloating || ! panel || ! canvas ) {
			return;
		}

		const isNear = ( a: number, b: number ) => Math.abs( a - b ) < 1;

		let range: number | undefined;
		const syncRange = () => {
			const next = canvas.scrollHeight - canvas.clientHeight;
			if ( next !== range ) {
				range = next;
				panel.style.setProperty(
					'--canvas-scroll-range',
					`${ next }px`
				);
			}
		};

		// A programmatic scroll fires its own `scroll` event a frame later,
		// by which time the other side may have scrolled on (the compositor
		// scrolls ahead of the main thread). Each side remembers where it was
		// scrolled to and ignores that echo, or it would drag the other side
		// back on every frame.
		let panelEcho = -1;
		let canvasEcho = -1;

		// `instant` overrides a theme's `scroll-behavior: smooth`, which
		// would animate every sync.
		const scrollPanelTo = ( top: number ) => {
			panel.scrollTo( { top, behavior: 'instant' } );
			panelEcho = panel.scrollTop;
		};
		const fromCanvas = () => {
			const top = canvas.scrollTop;
			const isEcho = isNear( top, canvasEcho );
			canvasEcho = -1;
			if ( ! isEcho && ! isNear( panel.scrollTop, top ) ) {
				scrollPanelTo( top );
			}
		};
		// The canvas owns the position: when it can't follow (its room for
		// a newly expanded thread isn't there yet), the panel snaps back.
		const fromPanel = () => {
			const top = panel.scrollTop;
			const isEcho = isNear( top, panelEcho );
			panelEcho = -1;
			if ( isEcho || isNear( canvas.scrollTop, top ) ) {
				return;
			}
			canvas.scrollTo( { top, behavior: 'instant' } );
			canvasEcho = canvas.scrollTop;
			if ( ! isNear( canvasEcho, top ) ) {
				scrollPanelTo( canvasEcho );
			}
		};
		syncRange();
		fromCanvas();

		// Range only: a clamped scroller fires its own scroll event, and
		// syncing positions here would undo a panel scroll whose event is
		// still pending. The body is observed too, since a theme's
		// `html { height: 100% }` keeps the root box fixed as content grows.
		const { body, defaultView: view } = canvas.ownerDocument;
		const resizeObserver = new window.ResizeObserver( syncRange );
		resizeObserver.observe( canvas );
		resizeObserver.observe( body );
		resizeObserver.observe( panel );

		// Root scrolling elements (documentElement/body) don't fire scroll
		// on themselves; capture on the window catches them in either canvas.
		// Scrollable blocks fire there too, and are skipped.
		const onCanvasScroll = ( event: Event ) => {
			if (
				event.target === canvas ||
				event.target === canvas.ownerDocument
			) {
				fromCanvas();
			}
		};
		const listenerOptions = { passive: true, capture: true };
		view!.addEventListener( 'scroll', onCanvasScroll, listenerOptions );
		panel.addEventListener( 'scroll', fromPanel, { passive: true } );
		return () => {
			resizeObserver.disconnect();
			view!.removeEventListener(
				'scroll',
				onCanvasScroll,
				listenerOptions
			);
			panel.removeEventListener( 'scroll', fromPanel );
			panel.style.removeProperty( '--canvas-scroll-range' );
		};
	}, [ sidebarRef, isFloating, canvas ] );
}

/**
 * Offsets the threads by the canvas frame and its scrollbar.
 *
 * @param props
 * @param props.sidebarRef     Ref to the floating panel.
 * @param props.frameOffset    Canvas frame top, relative to the panel.
 * @param props.scrollbarWidth Width of the canvas scrollbar.
 * @param props.isFloating     Whether the notes float over the canvas.
 */
function usePanelOffsets( {
	sidebarRef,
	frameOffset,
	scrollbarWidth,
	isFloating,
}: {
	sidebarRef: RefObject< HTMLElement | null >;
	frameOffset: number;
	scrollbarWidth: number;
	isFloating: boolean;
} ) {
	useLayoutEffect( () => {
		const panel = sidebarRef?.current;
		if ( ! isFloating || ! panel ) {
			return;
		}
		panel.style.setProperty( '--canvas-offset', `${ frameOffset }px` );
		panel.style.setProperty(
			'--canvas-scrollbar-width',
			`${ scrollbarWidth }px`
		);
		return () => {
			panel.style.removeProperty( '--canvas-offset' );
			panel.style.removeProperty( '--canvas-scrollbar-width' );
		};
	}, [ sidebarRef, isFloating, frameOffset, scrollbarWidth ] );
}

export function useFloatingBoard( {
	threads,
	selectedNoteId,
	isFloating,
	sidebarRef,
	orderedBlockIds,
}: {
	threads: ThreadRecord[];
	selectedNoteId?: NoteId;
	isFloating: boolean;
	sidebarRef: RefObject< HTMLElement | null >;
	orderedBlockIds: string[];
} ) {
	const [ store ] = useState( createBoardStore );

	// Only floating mode needs measurements; without a subscriber the store
	// drops its observer.
	const { heights, anchorRects, canvas, frameOffset, scrollbarWidth } =
		useSyncExternalStore(
			isFloating ? store.subscribe : subscribeNoop,
			store.getSnapshot
		);

	// Moving blocks shifts anchors without resizing anything or re-registering.
	useLayoutEffect( () => {
		store.requestMeasure();
	}, [ store, threads, orderedBlockIds ] );

	// Derived during render, so a resize reaches the screen in the same paint.
	const { positions: notePositions, contentHeight } = useMemo(
		() =>
			getThreadLayout( {
				threads,
				selectedNoteId,
				blockRects: anchorRects,
				heights,
			} ),
		[ threads, selectedNoteId, anchorRects, heights ]
	);

	useCanvasRoom( { canvas, contentHeight, isFloating } );
	useMirroredScroll( { sidebarRef, canvas, isFloating } );
	usePanelOffsets( { sidebarRef, frameOffset, scrollbarWidth, isFloating } );

	return {
		notePositions,
		heights,
		registerThread: store.registerThread,
		unregisterThread: store.unregisterThread,
	};
}
