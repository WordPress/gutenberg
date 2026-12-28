/**
 * Where suggestions are persisted. This is the swap point for a different
 * backend (a Yjs document, say): everything above it works with payloads and
 * comment ids and never sees the storage shape.
 *
 * The comment-meta store keeps each suggestion as a `note` comment on the
 * post, with the payload serialized to the `_wp_suggestion` meta and the
 * reviewer's decision in `_wp_suggestion_status`. It reads and writes through
 * core-data, except for the one question that has to skip the loaded copy
 * (`fetchServerState`): no block tree access, no notices. It only ever writes
 * a provisional decision: the server makes it final when the post is saved.
 *
 * Nothing else in the editor reads the comment entity for a suggestion or
 * touches the meta; a lint rule holds the line.
 */
import apiFetch from '@wordpress/api-fetch';
import { useMemo } from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import {
	PAYLOAD_MAX_BYTES,
	parseSuggestionPayload,
	payloadByteLength,
} from './operations';
import type { SuggestionPayload } from './operations';
import {
	APPLIED,
	APPLIED_UNSAVED,
	OUTDATED,
	PENDING,
	REJECTED,
	REJECTED_UNSAVED,
	getProvisionalStatus,
	isPendingStatus,
} from './suggestion-status';
import type { SuggestionDecision, SuggestionStatus } from './suggestion-status';
import type { WriteResult } from './decision-batch';
import { saveNotes } from './save-notes';
import { getNoteThreadsQuery } from '../collab-sidebar/utils/note-threads-query';

/**
 * A suggestion note as the rest of the editor sees it: the payload parsed,
 * the status read, and nothing of how either is stored.
 */
export interface SuggestionNote {
	id: number;
	postId: number;
	authorId: number;
	authorName: string;
	/** The thread it replies to, or 0 for a thread. */
	parentId: number;
	/** Whether the comment is a note. */
	isNote: boolean;
	/** Whether the discussion is open, decided or not. */
	isOpen: boolean;
	/** Whether the note carries a suggestion, even one this editor can't read. */
	isSuggestion: boolean;
	status: SuggestionStatus;
	/** Open and pending. */
	awaitingDecision: boolean;
	payload: SuggestionPayload | null;
	/** The user who decided it, or 0. */
	decidedBy: number;
	/** Whether the last save left its proposals in the post content. */
	extractionSkipped: boolean;
}

/** A note as the server has it now. */
export interface SuggestionServerState {
	awaitingDecision: boolean;
	replied: boolean;
}

/** A decision to record on a note. */
export interface ProvisionalDecision {
	commentId: number | string;
	decision: SuggestionDecision;
	payload?: SuggestionPayload | null;
}

export interface SuggestionStore {
	/**
	 * Create a pending note carrying the payload.
	 *
	 * @param postId  Post the note belongs to.
	 * @param payload Suggestion payload.
	 * @return The saved comment record.
	 */
	createNote: (
		postId: number,
		payload: SuggestionPayload
	) => Promise< any >;
	/**
	 * Replace the payload on an existing note without changing its author,
	 * status, or thread identity.
	 *
	 * @param commentId Comment id.
	 * @param payload   Suggestion payload.
	 * @return The saved comment record.
	 */
	updateNote: (
		commentId: number | string,
		payload: SuggestionPayload
	) => Promise< any >;
	/**
	 * Trash a note.
	 *
	 * @param commentId Comment id.
	 */
	trashNote: ( commentId: number | string ) => Promise< void >;
	/**
	 * Record the reviewer's decision as provisional (`applied-unsaved` /
	 * `rejected-unsaved`). The note stays open (`hold`) until a post save
	 * without the suggestion's anchor lets the server finalize it.
	 *
	 * @param commentId Comment id.
	 * @param decision  The decision.
	 * @param payload   The payload to keep with the decision, when it
	 *                  records what the suggestion said.
	 * @return The saved comment record.
	 */
	setProvisionalDecision: (
		commentId: number | string,
		decision: SuggestionDecision,
		payload?: SuggestionPayload | null
	) => Promise< any >;
	/**
	 * Record many decisions at once. What the server answers is returned and
	 * not loaded, so the editor does not update once per note: pass the
	 * records to `receiveNotes`.
	 *
	 * @param decisions The decisions, as `setProvisionalDecision` takes them.
	 * @return A saved record or an error for each, in the same order.
	 */
	setProvisionalDecisions: (
		decisions: ProvisionalDecision[]
	) => Promise< WriteResult[] >;
	/**
	 * Load saved records, in one update.
	 *
	 * @param records Comment records.
	 */
	receiveNotes: ( records: any[] ) => void;
	/**
	 * Put many notes back to awaiting a decision.
	 *
	 * @param commentIds Comment ids.
	 * @return A saved record or an error for each, in the same order.
	 */
	reopenNotes: (
		commentIds: Array< number | string >
	) => Promise< WriteResult[] >;
	/**
	 * Put a note back to awaiting a decision, from a decision or from the
	 * trash.
	 *
	 * @param commentId Comment id.
	 * @return The saved comment record.
	 */
	reopenNote: ( commentId: number | string ) => Promise< any >;
	/**
	 * The note as loaded, starting a fetch when it is not.
	 *
	 * @param commentId Comment id.
	 * @return The note, or undefined while it is not loaded.
	 */
	getSuggestion: (
		commentId: number | string
	) => SuggestionNote | null | undefined;
	/**
	 * The note, fetched when it is not loaded. Rejects when the fetch fails,
	 * with the error the server answered with, and the next call fetches
	 * again.
	 *
	 * @param commentId Comment id.
	 * @return The note, or undefined when there is none.
	 */
	resolveSuggestion: (
		commentId: number | string
	) => Promise< SuggestionNote | null | undefined >;
	/**
	 * Whether an id names a note on another post, or no comment at all.
	 *
	 * @param commentId Comment id.
	 * @param postId    The current post id.
	 * @return True or false, or undefined while the lookup has not answered.
	 */
	isForeignNote: (
		commentId: number | string,
		postId: unknown
	) => boolean | undefined;
	/**
	 * Every note on a post, as loaded with the notes sidebar's list.
	 *
	 * @param postId Post id.
	 * @return The notes, or null while the list is not loaded.
	 */
	getPostSuggestions: ( postId: number ) => SuggestionNote[] | null;
	/**
	 * Whether the loaded notes include a reply to a note.
	 *
	 * @param postId    Post id.
	 * @param commentId Comment id.
	 * @return True or false, or undefined while the list is not loaded.
	 */
	hasLoadedReplies: (
		postId: number,
		commentId: number | string
	) => boolean | undefined;
	/**
	 * Ask the server whether a note still awaits a decision and whether
	 * anyone has replied to it, bypassing what is loaded.
	 *
	 * @param postId    Post id.
	 * @param commentId Comment id.
	 * @return The state, or null when the request failed.
	 */
	fetchServerState: (
		postId: number,
		commentId: number | string
	) => Promise< SuggestionServerState | null >;
	/**
	 * Drop the loaded notes of a post, so they are fetched again.
	 *
	 * @param postId Post id.
	 */
	invalidatePostSuggestions: ( postId: number ) => void;
}

const STATUSES = new Set< string >( [
	PENDING,
	APPLIED_UNSAVED,
	REJECTED_UNSAVED,
	APPLIED,
	REJECTED,
	OUTDATED,
] );

/**
 * A note's status. Absent meta, and a value this client does not know, read
 * as pending: offering the decision again is the safe display.
 *
 * @param record Note comment record.
 * @return The status.
 */
function readStatus( record: any ): SuggestionStatus {
	const status = record?.meta?._wp_suggestion_status;
	return STATUSES.has( status ) ? status : PENDING;
}

/*
 * The last payload parsed per note, so a record that comes back with the
 * same payload keeps the same object.
 */
const parsedPayloads = new Map<
	number,
	{ raw: unknown; payload: SuggestionPayload | null }
>();

function readPayload( record: any ): SuggestionPayload | null {
	const raw = record?.meta?._wp_suggestion;
	const id = Number( record?.id );
	if ( ! Number.isFinite( id ) ) {
		return parseSuggestionPayload( raw );
	}
	const cached = parsedPayloads.get( id );
	if ( cached && cached.raw === raw ) {
		return cached.payload;
	}
	const payload = parseSuggestionPayload( raw );
	parsedPayloads.set( id, { raw, payload } );
	return payload;
}

const views = new WeakMap< object, SuggestionNote >();

/**
 * Read a note comment record, such as a thread the notes sidebar loaded, as
 * a suggestion note. The same record gives the same object.
 *
 * @param record Note comment record.
 * @return The note, or the record itself when it is null or undefined.
 */
export function getSuggestionNote(
	record: any
): SuggestionNote | null | undefined {
	if ( record === null || record === undefined ) {
		return record;
	}
	let view = views.get( record );
	if ( ! view ) {
		const status = readStatus( record );
		const isOpen = record.status === 'hold';
		view = {
			id: Number( record.id ),
			postId: Number( record.post ),
			authorId: Number( record.author ),
			authorName: record.author_name ?? '',
			parentId: Number( record.parent ?? 0 ),
			isNote: record.type === 'note',
			isOpen,
			isSuggestion: !! record.meta?._wp_suggestion,
			status,
			awaitingDecision: isOpen && isPendingStatus( status ),
			payload: readPayload( record ),
			decidedBy: Number( record.meta?._wp_suggestion_decided_by ) || 0,
			extractionSkipped:
				record.meta?._wp_suggestion_extraction_skipped === true,
		};
		views.set( record, view );
	}
	return view;
}

/*
 * One list per loaded list, so a selector that returns it returns the same
 * array until the list changes.
 */
const lists = new WeakMap< object, SuggestionNote[] >();

/**
 * Refuse a payload the REST controller would reject, before the request
 * leaves the browser.
 *
 * @param payload Payload about to be written.
 */
function assertPayloadFits( payload: SuggestionPayload ) {
	if ( payloadByteLength( payload ) > PAYLOAD_MAX_BYTES ) {
		throw new Error( __( 'Suggestion is too large to save.' ) );
	}
}

/**
 * The note fields that record a decision.
 *
 * @param decision           The decision.
 * @param decision.commentId Comment id.
 * @param decision.decision  What was decided.
 * @param decision.payload   The payload to keep with it.
 * @return Fields to save.
 */
function decisionFields( {
	commentId,
	decision,
	payload,
}: ProvisionalDecision ) {
	// The record is a convenience: one too large to store is left out
	// and the decision still lands.
	const keepsPayload =
		!! payload && payloadByteLength( payload ) <= PAYLOAD_MAX_BYTES;
	return {
		id: commentId,
		status: 'hold',
		meta: {
			_wp_suggestion_status: getProvisionalStatus( decision ),
			...( keepsPayload && {
				_wp_suggestion: JSON.stringify( payload ),
			} ),
		},
	};
}

/**
 * The note fields that put it back to awaiting a decision.
 *
 * @param commentId Comment id.
 * @return Fields to save.
 */
function reopenedFields( commentId: number | string ) {
	return {
		id: commentId,
		status: 'hold',
		/*
		 * `pending` rather than clearing the meta: the registered enum
		 * rejects the empty string, and readers treat `pending` and
		 * absent meta the same - awaiting a decision.
		 */
		meta: { _wp_suggestion_status: PENDING },
	};
}

/**
 * The comment-meta backed store for a registry.
 *
 * @param registry Data registry holding the core-data store.
 * @return The store.
 */
export function createCommentMetaSuggestionStore(
	registry: any
): SuggestionStore {
	const save = ( record: Record< string, any > ) =>
		registry
			.dispatch( coreStore )
			.saveEntityRecord( 'root', 'comment', record, {
				throwOnError: true,
			} );

	const saveMany = ( records: Parameters< typeof saveNotes >[ 0 ] ) =>
		saveNotes( records, {
			save,
			pathOf: ( id ) => `/wp/v2/comments/${ id }`,
		} );

	const store: SuggestionStore = {
		async createNote( postId, payload ) {
			assertPayloadFits( payload );
			return await save( {
				post: postId,
				content: '',
				status: 'hold',
				type: 'note',
				parent: 0,
				meta: {
					_wp_suggestion: JSON.stringify( payload ),
				},
			} );
		},

		async updateNote( commentId, payload ) {
			assertPayloadFits( payload );
			return await save( {
				id: commentId,
				meta: {
					_wp_suggestion: JSON.stringify( payload ),
				},
			} );
		},

		async trashNote( commentId ) {
			await save( { id: commentId, status: 'trash' } );
		},

		async setProvisionalDecision( commentId, decision, payload ) {
			return await save(
				decisionFields( { commentId, decision, payload } )
			);
		},

		setProvisionalDecisions( decisions ) {
			return saveMany( decisions.map( decisionFields ) );
		},

		receiveNotes( records ) {
			if ( records.length ) {
				( registry.dispatch( coreStore ) as any ).receiveEntityRecords(
					'root',
					'comment',
					records
				);
			}
		},

		async reopenNote( commentId ) {
			return await save( reopenedFields( commentId ) );
		},

		reopenNotes( commentIds ) {
			return saveMany( commentIds.map( reopenedFields ) );
		},

		getSuggestion( commentId ) {
			// Defensive: core-data is not registered in every registry.
			return getSuggestionNote(
				( registry.select( coreStore ) as any )?.getEntityRecord?.(
					'root',
					'comment',
					commentId
				)
			);
		},

		async resolveSuggestion( commentId ) {
			const args = [ 'root', 'comment', commentId ] as const;
			try {
				return getSuggestionNote(
					await registry
						.resolveSelect( coreStore )
						.getEntityRecord( ...args )
				);
			} catch ( error ) {
				// A failed resolution is remembered, and would answer every
				// later call without asking the server again.
				registry
					.dispatch( coreStore )
					.invalidateResolution( 'getEntityRecord', [ ...args ] );
				throw error;
			}
		},

		isForeignNote( commentId, postId ) {
			const core: any = registry.select( coreStore );
			if ( ! core?.getEntityRecord ) {
				return false;
			}
			const args = [ 'root', 'comment', Number( commentId ) ];
			const note =
				core.__experimentalGetEntityRecordNoResolver( ...args ) ??
				core.getEntityRecord( ...args );
			if ( note ) {
				return (
					( note.post !== undefined && note.post !== postId ) ||
					( note.type !== undefined && note.type !== 'note' )
				);
			}
			if ( ! core.hasFinishedResolution( 'getEntityRecord', args ) ) {
				return undefined;
			}
			const error: any = core.getResolutionError?.(
				'getEntityRecord',
				args
			);
			return (
				error?.code === 'rest_comment_invalid_id' ||
				error?.data?.status === 404
			);
		},

		getPostSuggestions( postId ) {
			const records: any[] | null | undefined = registry
				.select( coreStore )
				.getEntityRecords(
					'root',
					'comment',
					getNoteThreadsQuery( postId )
				);
			if ( ! records ) {
				return null;
			}
			let list = lists.get( records );
			if ( ! list ) {
				list = records.map( ( record ) =>
					getSuggestionNote( record )!
				);
				lists.set( records, list );
			}
			return list;
		},

		hasLoadedReplies( postId, commentId ) {
			const notes = store.getPostSuggestions( postId );
			if ( ! notes ) {
				return undefined;
			}
			return notes.some(
				( note ) => String( note.parentId ) === String( commentId )
			);
		},

		async fetchServerState( postId, commentId ) {
			try {
				const [ record, replies ]: any[] = await Promise.all( [
					apiFetch( {
						path: addQueryArgs( `/wp/v2/comments/${ commentId }`, {
							context: 'edit',
							_fields: 'status,meta',
						} ),
					} ),
					apiFetch( {
						path: addQueryArgs( '/wp/v2/comments', {
							...getNoteThreadsQuery( postId ),
							parent: commentId,
							// Existence is the whole question.
							per_page: 1,
							_fields: 'id',
						} ),
					} ),
				] );
				return {
					awaitingDecision:
						record?.status === 'hold' &&
						isPendingStatus( readStatus( record ) ),
					replied: replies.length > 0,
				};
			} catch {
				return null;
			}
		},

		invalidatePostSuggestions( postId ) {
			( registry.dispatch( coreStore ) as any ).invalidateResolution(
				'getEntityRecords',
				[ 'root', 'comment', getNoteThreadsQuery( postId ) ]
			);
		},
	};
	return store;
}

/**
 * The suggestion store for the current registry.
 *
 * @return The store.
 */
export function useSuggestionStore(): SuggestionStore {
	const registry = useRegistry();
	return useMemo(
		() => createCommentMetaSuggestionStore( registry ),
		[ registry ]
	);
}
