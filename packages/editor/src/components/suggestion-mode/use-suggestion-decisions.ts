/**
 * Apply and reject: the reviewer's half of Suggestion mode. Each decision
 * records a provisional status through the suggestion store, then reads the
 * live block, computes the change with the pure operations and dispatches it
 * past the interceptor. A failed status write leaves the editor untouched.
 * The decision becomes final when the post is saved. Notices and the
 * grouped-replacement fan-out live here too.
 */
import { useCallback, useRef } from '@wordpress/element';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { speak } from '@wordpress/a11y';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useSuggestionSession } from './suggestion-session';
import {
	describeAnchor,
	describePayloadAnchor,
	findInlineMarker,
	getAnchorIndex,
	isAnchorPresent,
	isAnchorStillPresent,
} from './anchor-index';
import {
	getAttributeApplyRefusal,
	STRUCTURAL_MARKER_TYPES,
} from './apply-refusal';
import {
	markerForNote,
	nestedMarkerFor,
	proposedAttributes,
	withoutMarkerEntry,
	withoutOutdatedProposals,
	withoutProposedAttributes,
} from './marker';
import { getNoteIdsFromMetadata } from '../collab-sidebar/utils/metadata';
import {
	formatDeltaFromOriginal,
	rebaseFormatDelta,
	sanitizeFormatDelta,
	rebaseFormatOriginal,
	resolveSuggestionInBlock,
} from '../inline-suggestions';
import type {
	BlockResolution,
	FormatDelta,
	FormatRevision,
	InlineSuggestionType,
} from '../inline-suggestions';
import {
	INLINE_OP_TYPE,
	applyOperations,
	findBlockByNoteId,
	findGroupId,
	findInlineOp,
	findStructuralOp,
	hasAttributeConflict,
	operationsAsProposed,
	planStructuralApply,
	planStructuralReject,
} from './operations';
import type { BlockPlan, PlanStep, SuggestionPayload } from './operations';
import { rememberBlocks } from './block-restore';
import { isCopyOf, isSameAuthor } from './copies';
import { createDecisionBatch } from './decision-batch';
import type { BatchedChange, DecisionBatch } from './decision-batch';
import {
	isSuggestionDecisionInFlight,
	withDecisionInFlight,
} from './decision-state';
import {
	isRemovedByDecision,
	rememberRemovedByDecision,
} from './removed-by-decision';
import { snapshotDecidedPayload } from './decision-snapshot';
import { getSuggestionNote, useSuggestionStore } from './suggestion-store';
import type { ProvisionalDecision, SuggestionNote } from './suggestion-store';
import { PENDING, isFinalStatus, isPendingStatus } from './suggestion-status';
import type { SuggestionDecision } from './suggestion-status';

/**
 * The inline suggestion type a payload's op names, defaulting to a deletion
 * as the decision paths always have.
 *
 * @param inlineOp The payload's inline op.
 * @return Inline suggestion type.
 */
function inlineTypeOf( inlineOp: any ): InlineSuggestionType {
	return [ 'add', 'replace', 'format' ].includes( inlineOp?.suggestionType )
		? inlineOp.suggestionType
		: 'del';
}

/*
 * Rebased originals of formatting changes, per registry, from the moment a
 * decision computes them. The note write that persists one is a round trip,
 * and a reject of that change must not restore the stale original meanwhile.
 * Every note's decision hook shares this, as each `Note` has its own hook.
 */
const rebasedOriginals = new WeakMap< object, Map< string, string > >();

function rebasedOriginalsOf( registry: object ) {
	let originals = rebasedOriginals.get( registry );
	if ( ! originals ) {
		originals = new Map();
		rebasedOriginals.set( registry, originals );
	}
	return originals;
}

/*
 * Revised deltas of formatting changes, per registry, from the moment a
 * decision computes them, for the same reason as `rebasedOriginals`.
 */
const revisedDeltas = new WeakMap< object, Map< string, FormatDelta > >();

function revisedDeltasOf( registry: object ) {
	let deltas = revisedDeltas.get( registry );
	if ( ! deltas ) {
		deltas = new Map();
		revisedDeltas.set( registry, deltas );
	}
	return deltas;
}

/**
 * The attribute update that drops a block's attribute proposal: the whole
 * marker for a pending-attributes marker, only `after` on a structural one.
 *
 * @param currentAttributes Block's current attributes.
 * @return Partial attributes for `updateBlockAttributes`, or null when the
 * block proposes nothing.
 */
function clearProposedAttributes(
	currentAttributes: Record< string, any > | null | undefined
) {
	const metadata = withoutProposedAttributes( currentAttributes?.metadata );
	return metadata ? { metadata } : null;
}

/**
 * Why a suggestion is left open when its block no longer holds what the
 * suggestion was made on.
 *
 * @return The reason, a full sentence.
 */
const changedSinceReason = () =>
	__( 'The block has changed since the suggestion was made.' );

/**
 * Note records loaded in one update of the store. Each renders its card, and
 * a hundred take well under a second.
 */
const RECORDS_PER_UPDATE = 100;

export interface DecisionArgs {
	commentId: number | string;
	clientId?: string;
	payload?: SuggestionPayload | null;
}

/**
 * Apply/reject callbacks for the current editor.
 *
 * @return The decision callbacks.
 */
export function useSuggestionDecisions() {
	const store = useSuggestionStore();
	const { createNotice: dispatchNotice } = useDispatch( noticesStore );
	/*
	 * The batch `decideAll` is running, if any. The per-suggestion code below
	 * reads it to gather its content change and its notices with the others.
	 */
	const batchRef = useRef< DecisionBatch< ProvisionalDecision > | null >(
		null
	);
	/*
	 * Notes the running batch revises, sent once its changes stand: a group
	 * that fails halfway takes its revisions back with its changes.
	 */
	const revisedNotesRef = useRef( new Map< number, SuggestionPayload >() );
	const {
		updateBlockAttributes,
		removeBlock,
		insertBlock,
		moveBlockToPosition,
		__unstableMarkLastChangeAsPersistent: markLastChangeAsPersistent,
	} = useDispatch( blockEditorStore );
	const {
		getBlockAttributes: selectBlockAttributes,
		getClientIdsWithDescendants: selectClientIdsWithDescendants,
	} = useSelect( blockEditorStore );
	const { requestInterceptorBypass } = useSuggestionSession();
	const registry = useRegistry();

	/*
	 * Tell the user about one suggestion. A batch reports once, at its end,
	 * so it keeps the message instead.
	 */
	const createNotice = useCallback(
		(
			status: 'success' | 'warning' | 'error',
			message: string,
			options: Record< string, unknown >,
			commentId?: number | string
		) => {
			if ( ! batchRef.current ) {
				dispatchNotice( status, message, options );
			} else if ( commentId !== undefined ) {
				batchRef.current.problems.set( String( commentId ), message );
			}
		},
		[ dispatchNotice ]
	);

	/**
	 * Dispatch a planned set of block-tree effects.
	 *
	 * @param plan The plan.
	 */
	const runPlan = useCallback(
		( plan: BlockPlan ) => {
			const run = ( step: PlanStep ) => {
				switch ( step.step ) {
					case 'bypass':
						requestInterceptorBypass( step.clientId );
						break;
					case 'updateBlockAttributes':
						updateBlockAttributes( step.clientId, step.attributes );
						break;
					case 'removeBlock':
						removeBlock( step.clientId, step.selectPrevious );
						break;
					case 'insertBlock':
						insertBlock(
							step.block,
							step.index,
							step.rootClientId,
							step.updateSelection
						);
						break;
					case 'moveBlockToPosition':
						moveBlockToPosition(
							step.clientId,
							step.fromRootClientId,
							step.toRootClientId,
							step.index
						);
						break;
				}
			};
			plan.steps.forEach( run );
			if ( plan.batched.length > 0 ) {
				registry.batch( () => plan.batched.forEach( run ) );
			}
		},
		[
			requestInterceptorBypass,
			updateBlockAttributes,
			removeBlock,
			insertBlock,
			moveBlockToPosition,
			registry,
		]
	);

	/**
	 * The block a note targets: the one the caller resolved, or the one whose
	 * `metadata.noteId` links to the note.
	 *
	 * @param clientId  Block client id, if the caller resolved one.
	 * @param commentId Comment id.
	 * @return The target client id, or undefined.
	 */
	const resolveTarget = useCallback(
		( clientId: string | undefined, commentId: number | string ) =>
			clientId ||
			findBlockByNoteId(
				selectClientIdsWithDescendants?.() ?? [],
				selectBlockAttributes,
				commentId
			),
		[ selectClientIdsWithDescendants, selectBlockAttributes ]
	);

	/**
	 * Where an inline suggestion's marker is. The marker is found by its id
	 * wherever it sits: a merge or a transform leaves it in a block that
	 * `metadata.noteId` does not link, or under another attribute name. The
	 * linked block and the payload's attribute are tried first, and are the
	 * answer when the content holds no marker for the note.
	 *
	 * @param clientId  Block client id, if the caller resolved one.
	 * @param commentId Comment id.
	 * @param attribute Attribute the payload names.
	 * @return The block and attribute to decide on, or undefined.
	 */
	const resolveInlineTarget = useCallback(
		(
			clientId: string | undefined,
			commentId: number | string,
			attribute: string
		) => {
			const linked = resolveTarget( clientId, commentId );
			return (
				findInlineMarker(
					{
						getClientIdsWithDescendants:
							selectClientIdsWithDescendants,
						getBlockAttributes: selectBlockAttributes,
					},
					commentId,
					{ clientId: linked, attribute }
				) ?? ( linked ? { clientId: linked, attribute } : undefined )
			);
		},
		[ resolveTarget, selectClientIdsWithDescendants, selectBlockAttributes ]
	);

	/*
	 * Land an inline decision on its block. A decision that takes out a
	 * table's last row leaves a block with nothing to save, so it goes too.
	 */
	const writeResolution = useCallback(
		( clientId: string, resolution: BlockResolution ) => {
			requestInterceptorBypass( clientId );
			if ( resolution.isBlockEmptied ) {
				removeBlock( clientId, false );
			} else {
				updateBlockAttributes( clientId, resolution.attributes );
			}
		},
		[ requestInterceptorBypass, removeBlock, updateBlockAttributes ]
	);

	/**
	 * Record a decision, then make its change to the content.
	 *
	 * The provisional status is written first, for every kind of suggestion:
	 * a failed write then changes nothing, and the content can never lose a
	 * suggestion's anchor before the server knows a decision was made, so a
	 * save racing the decision cannot read it as someone else's removal
	 * (`outdated`). If the content change itself fails, the note goes back to
	 * pending, since the post still carries the suggestion.
	 *
	 * @param commentId      Comment id.
	 * @param decision       The decision.
	 * @param change         The content change. May return false when there
	 *                       is nothing it can change.
	 * @param change.check   Throws when the change must not run.
	 * @param change.run     Runs it.
	 * @param failureMessage Notice shown when the decision does not land.
	 * @return Whether the decision landed.
	 */
	const decide = useCallback(
		async (
			commentId: number | string,
			decision: SuggestionDecision,
			{ check, run }: BatchedChange,
			failureMessage: string
		) => {
			const fail = ( error: any ) => {
				createNotice(
					'error',
					error?.message || failureMessage,
					{ type: 'snackbar', isDismissible: true },
					commentId
				);
				return false;
			};
			const batch = batchRef.current;
			try {
				// The server keeps the payload of a note with a final
				// status as it is, so deciding one again records nothing.
				const note = store.getSuggestion( commentId );
				const payload = isFinalStatus( note?.status ?? PENDING )
					? null
					: snapshotDecidedPayload(
							registry.select( blockEditorStore ),
							commentId,
							note?.payload ?? null
						);
				if ( batch ) {
					await batch.record( String( commentId ), {
						commentId,
						decision,
						payload,
					} );
				} else {
					await store.setProvisionalDecision(
						commentId,
						decision,
						payload
					);
				}
			} catch ( error: any ) {
				return fail( error );
			}
			let changed = false as boolean | void;
			let changeError: any;
			if ( batch ) {
				( { changed, error: changeError } = await batch.change(
					String( commentId ),
					{ check, run }
				) );
			} else {
				const before = getAnchorIndex(
					registry.select( blockEditorStore ),
					true
				);
				registry.batch( () => {
					try {
						check?.( false );
						changed = run();
					} catch ( error: any ) {
						changed = false;
						changeError = error;
					}
					if ( changed !== false ) {
						rememberRemovedByDecision( registry, before, [
							String( commentId ),
						] );
					}
				} );
			}
			if ( changed === false ) {
				// A batch reopens its notes together.
				if ( ! batch ) {
					await store.reopenNote( commentId ).catch( () => {} );
				}
				return fail( changeError );
			}
			return true;
		},
		[ store, createNotice, registry ]
	);

	/*
	 * A formatting change's recorded original as the note has it now. An
	 * accepted deletion inside the change rebases it on the note, and the
	 * payload a caller holds may predate that write.
	 */
	const liveBeforeHTML = useCallback(
		( commentId: number | string, inlineOp: any ) => {
			const rebased = rebasedOriginalsOf( registry ).get(
				String( commentId )
			);
			if ( rebased !== undefined ) {
				return rebased;
			}
			const live = findInlineOp(
				store.getSuggestion( commentId )?.payload?.operations
			);
			return typeof live?.beforeHTML === 'string'
				? live.beforeHTML
				: inlineOp.beforeHTML;
		},
		[ store, registry ]
	);

	/*
	 * The delta of each formatting change in a value, as its note has it now:
	 * a decision's revision, the payload's `delta`, or for a note written
	 * before deltas, one derived from its recorded original.
	 */
	const formatDeltasFor = useCallback(
		( value: any ) => ( formatId: string ) => {
			const revised = revisedDeltasOf( registry ).get( formatId );
			if ( revised ) {
				return revised;
			}
			const op = findInlineOp(
				store.getSuggestion( Number( formatId ) )?.payload?.operations
			);
			if ( op?.suggestionType !== 'format' ) {
				return null;
			}
			if ( Array.isArray( op.delta ) ) {
				return sanitizeFormatDelta( op.delta );
			}
			const original =
				rebasedOriginalsOf( registry ).get( formatId ) ?? op.beforeHTML;
			return typeof original === 'string'
				? formatDeltaFromOriginal( value, formatId, original )
				: null;
		},
		[ store, registry ]
	);

	const updateRevisedNote = useCallback(
		( noteId: number, payload: SuggestionPayload ) => {
			store.updateNote( noteId, payload ).catch( () => {
				// The note keeps what it had; a later decision on that
				// change reads the local revision until reload.
			} );
		},
		[ store ]
	);

	/*
	 * Write a formatting change's revised payload to its note, keeping the
	 * revision locally until the write lands.
	 */
	const reviseFormatNote = useCallback(
		( formatId: string, revise: ( op: any ) => any ) => {
			const noteId = Number( formatId );
			const formatPayload =
				revisedNotesRef.current.get( noteId ) ??
				store.getSuggestion( noteId )?.payload;
			if ( ! formatPayload ) {
				return;
			}
			const index = formatPayload.operations.findIndex(
				( op: any ) =>
					op.type === INLINE_OP_TYPE && op.suggestionType === 'format'
			);
			if ( index === -1 ) {
				return;
			}
			const revised = revise( formatPayload.operations[ index ] );
			const operations = formatPayload.operations.slice();
			operations[ index ] = revised;
			if ( typeof revised.beforeHTML === 'string' ) {
				rebasedOriginalsOf( registry ).set(
					formatId,
					revised.beforeHTML
				);
			}
			if ( Array.isArray( revised.delta ) ) {
				revisedDeltasOf( registry ).set( formatId, revised.delta );
			}
			// A suggestion this batch decides too needs no revised payload.
			if ( batchRef.current?.keys.includes( formatId ) ) {
				return;
			}
			const revisedPayload = { ...formatPayload, operations };
			if ( batchRef.current ) {
				revisedNotesRef.current.set( noteId, revisedPayload );
			} else {
				updateRevisedNote( noteId, revisedPayload );
			}
		},
		[ store, registry, updateRevisedNote ]
	);

	/**
	 * Follow up a landed inline decision on the suggestions it touched.
	 *
	 * - Suggestions it emptied (the deletions and formatting changes inside
	 *   a rejected addition) are announced. Their notes are left to the save
	 *   pass, which marks another author's note outdated, and to the note
	 *   collector, which trashes the reviewer's own.
	 * - A formatting change that lost characters (a deletion inside it was
	 *   accepted) gets its recorded original and proposed run rebased, or
	 *   rejecting it later would put the deleted words back.
	 * - A formatting change whose original no longer matched its run kept
	 *   its proposed formatting; say so.
	 *
	 * @param effect The decision's effect.
	 */
	const reportResolution = useCallback(
		( effect: BlockResolution[ 'effect' ] ) => {
			let emptied = 0;
			for ( const change of effect.affected.values() ) {
				if ( change === 'emptied' ) {
					emptied++;
				}
			}
			if ( emptied && ! batchRef.current ) {
				speak(
					sprintf(
						/* translators: %d: number of suggestions. */
						_n(
							'%d suggestion on this text is now outdated.',
							'%d suggestions on this text are now outdated.',
							emptied
						),
						emptied
					)
				);
			}
			if ( effect.restored === false ) {
				createNotice(
					'warning',
					__( 'The original formatting could not be restored.' ),
					{ type: 'snackbar', isDismissible: true }
				);
			}
			for ( const [ formatId, offsets ] of effect.formatRemovals ) {
				reviseFormatNote( formatId, ( op: any ) => ( {
					...op,
					...( typeof op.beforeHTML === 'string' && {
						beforeHTML: rebaseFormatOriginal(
							rebasedOriginalsOf( registry ).get( formatId ) ??
								op.beforeHTML,
							offsets
						),
					} ),
					...( typeof op.afterHTML === 'string' && {
						afterHTML: rebaseFormatOriginal(
							op.afterHTML,
							offsets
						),
					} ),
					...( Array.isArray(
						revisedDeltasOf( registry ).get( formatId ) ?? op.delta
					) && {
						delta: rebaseFormatDelta(
							revisedDeltasOf( registry ).get( formatId ) ??
								op.delta,
							offsets
						),
					} ),
				} ) );
			}
			for ( const [ formatId, revision ] of effect.formatRevisions ) {
				reviseFormatNote( formatId, ( op: any ): any => ( {
					...op,
					...( revision as FormatRevision ),
				} ) );
			}
		},
		[ createNotice, registry, reviseFormatNote ]
	);

	/*
	 * In a batch the next change runs right after this one, so what this one
	 * did to other suggestions is recorded at once. Otherwise it is reported
	 * once the decision has landed.
	 */
	const reportBatched = useCallback(
		( effect: BlockResolution[ 'effect' ] ) => {
			if ( batchRef.current ) {
				reportResolution( effect );
			}
		},
		[ reportResolution ]
	);
	const reportLanded = useCallback(
		( effect: BlockResolution[ 'effect' ] ) => {
			if ( ! batchRef.current ) {
				reportResolution( effect );
			}
		},
		[ reportResolution ]
	);

	/**
	 * Apply a suggestion: record the provisional decision on the note, then
	 * land the proposal on the live block. The post save makes it final.
	 *
	 * @param args           Apply arguments.
	 * @param args.commentId Comment id holding the suggestion
	 *                       (`_wp_suggestion` meta).
	 * @param args.clientId  Block client id of the apply target. May be
	 *                       undefined if the acting user opened the post
	 *                       fresh and the metadata linkage was never
	 *                       persisted — the apply path then scans the live
	 *                       tree by `metadata.noteId`.
	 * @param args.payload   Parsed payload (from `parseSuggestionPayload`).
	 * @return Whether the decision landed.
	 */
	const applyOneSuggestion = useCallback(
		async ( {
			commentId,
			clientId,
			payload,
		}: {
			commentId: number | string;
			clientId?: string;
			payload?: SuggestionPayload | null;
		} ) => {
			if ( ! payload || ! Array.isArray( payload.operations ) ) {
				createNotice(
					'error',
					__( 'Invalid suggestion payload.' ),
					{ type: 'snackbar', isDismissible: true },
					commentId
				);
				return false;
			}
			const inlineOp = findInlineOp( payload.operations );
			const inlineTarget = inlineOp
				? resolveInlineTarget( clientId, commentId, inlineOp.attribute )
				: undefined;
			const targetClientId =
				inlineTarget?.clientId ?? resolveTarget( clientId, commentId );

			if ( ! targetClientId ) {
				createNotice(
					'error',
					__(
						'Could not find the block this suggestion applies to.'
					),
					{ type: 'snackbar', isDismissible: true },
					commentId
				);
				return false;
			}

			/*
			 * The reviewer accepts what the block shows. The note can hold
			 * the same value with its entities encoded, and then the value
			 * shown is the one checked and applied.
			 */
			const accepted = {
				...payload,
				operations: operationsAsProposed(
					proposedAttributes(
						markerForNote(
							selectBlockAttributes( targetClientId ),
							commentId
						)
					),
					payload.operations,
					registry
						.select( blockEditorStore )
						.getBlockName( targetClientId )
				),
			};

			/*
			 * The attribute values a payload proposes are another author's,
			 * and the reviewer's save writes them. They are checked before
			 * anything is decided, and again as they land.
			 */
			const findRefusal = () =>
				getAttributeApplyRefusal( {
					blockName: registry
						.select( blockEditorStore )
						.getBlockName( targetClientId ),
					attributes: selectBlockAttributes( targetClientId ),
					commentId,
					payload: accepted,
				} );
			const refusal = findRefusal();
			if ( refusal ) {
				createNotice(
					'error',
					refusal,
					{ type: 'snackbar', isDismissible: true },
					commentId
				);
				return false;
			}
			const assertApplicable = () => {
				const late = findRefusal();
				if ( late ) {
					throw new Error( late );
				}
			};
			/*
			 * Text typed while the status is written would be overwritten.
			 * A conflict that was there before is one the reviewer was asked
			 * about, and an earlier change of a batch is not a conflict.
			 */
			const hasConflict = () =>
				hasAttributeConflict(
					selectBlockAttributes( targetClientId ) ?? {},
					accepted.operations
				);
			const isKnownConflict = hasConflict();
			const check = ( isUnderWay: boolean ) => {
				if ( ! isUnderWay && ! isKnownConflict && hasConflict() ) {
					throw new Error( changedSinceReason() );
				}
				assertApplicable();
			};

			const failureMessage = __( 'Failed to save suggestion status.' );

			// Inline suggestions live as a suggestion marker in a
			// single rich-text attribute. Apply resolves the marker by comment
			// id and rewrites that one attribute: a deletion drops the marked
			// text with its marker; an addition unwraps the marker so the
			// proposed text becomes permanent. The write bypasses the
			// Suggestion mode interceptor so it lands on the live block
			// instead of being reverted into the overlay.
			if ( inlineOp && inlineTarget ) {
				/*
				 * Accepting a deletion removes its characters, which can
				 * shrink or empty other suggestions nested with it; the
				 * effect says which, for `reportResolution` once the decision
				 * has landed.
				 */
				let effect: BlockResolution[ 'effect' ] | undefined;
				const landed = await decide(
					commentId,
					'applied',
					{
						run: () => {
							const resolution = resolveSuggestionInBlock(
								selectBlockAttributes( targetClientId ),
								{
									id: commentId,
									suggestionType: inlineTypeOf( inlineOp ),
									decision: 'accept',
									formatDeltas: formatDeltasFor,
								}
							);
							effect = resolution.effect;
							// The same block can hold a pending attribute proposal
							// in its marker; this write touches only the marked
							// attribute, so that proposal stays where it is (F-14).
							writeResolution( targetClientId, resolution );
							reportBatched( effect );
						},
					},
					failureMessage
				);
				if ( landed && effect ) {
					reportLanded( effect );
				}
				return landed;
			}

			// Structural ops (block-remove, block-insert-after, block-move)
			// mutate the tree rather than a single block's attributes, so they
			// run a planned set of block-editor actions.
			const structuralOp = findStructuralOp( accepted.operations );
			/*
			 * A suggestion nested on another author's (a second proposal, or
			 * a removal of their suggested block) is decided on its own: an
			 * accepted removal removes the block, an accepted proposal lands
			 * and leaves the block's other suggestions pending.
			 */
			const nested = nestedMarkerFor(
				selectBlockAttributes( targetClientId ),
				commentId
			);
			if ( nested && structuralOp?.type !== 'block-remove' ) {
				return decide(
					commentId,
					'applied',
					{
						check,
						run: () => {
							assertApplicable();
							const currentAttributes =
								selectBlockAttributes( targetClientId );
							const applied = applyOperations(
								currentAttributes,
								accepted.operations
							);
							requestInterceptorBypass( targetClientId );
							updateBlockAttributes( targetClientId, {
								...applied,
								metadata: withoutOutdatedProposals(
									withoutMarkerEntry(
										applied.metadata,
										commentId
									),
									applied
								),
							} );
						},
					},
					failureMessage
				);
			}
			if ( structuralOp ) {
				return decide(
					commentId,
					'applied',
					{
						check,
						run: () => {
							assertApplicable();
							const plan = planStructuralApply(
								structuralOp,
								accepted.operations,
								targetClientId,
								registry.select( blockEditorStore )
							);
							if ( plan ) {
								runPlan( plan );
							}
						},
					},
					failureMessage
				);
			}

			return decide(
				commentId,
				'applied',
				{
					check,
					run: () => {
						assertApplicable();
						const currentAttributes =
							selectBlockAttributes( targetClientId );
						// One update lands the proposed values and drops the
						// proposal, with any other author's proposal it left
						// with nothing to change.
						const applied = applyOperations(
							currentAttributes,
							accepted.operations
						);
						const metadata = withoutOutdatedProposals(
							clearProposedAttributes( applied )?.metadata ??
								applied.metadata,
							applied
						);
						// Bypass the Suggestion mode interceptor for this dispatch
						// so the applied attributes land on the live block instead
						// of being diverted into a proposal. Outside Suggestion
						// mode the interceptor isn't running and this is a no-op.
						requestInterceptorBypass( targetClientId );
						updateBlockAttributes( targetClientId, {
							...applied,
							...( metadata ? { metadata } : {} ),
						} );
					},
				},
				failureMessage
			);
		},
		[
			decide,
			updateBlockAttributes,
			selectBlockAttributes,
			resolveTarget,
			resolveInlineTarget,
			runPlan,
			createNotice,
			requestInterceptorBypass,
			registry,
			reportBatched,
			reportLanded,
			formatDeltasFor,
			writeResolution,
		]
	);

	/**
	 * Reject a suggestion: record the provisional decision on the note, then
	 * take the proposal out of the content. For structural suggestions (e.g.
	 * `block-remove`) that clears the `metadata.suggestion` marker on the live
	 * block so the dimmed/struck visual treatment goes away. The post save
	 * makes it final.
	 *
	 * @param args           Reject arguments.
	 * @param args.commentId Comment id of the rejected suggestion.
	 * @param args.clientId  Target block clientId, if known.
	 * @param args.payload   Parsed suggestion payload — inspected to detect
	 *                       a structural op so the marker can be cleared on
	 *                       the live block.
	 * @return Whether the decision landed.
	 */
	const rejectOneSuggestion = useCallback(
		async ( {
			commentId,
			clientId,
			payload,
		}: {
			commentId: number | string;
			clientId?: string;
			payload?: SuggestionPayload | null;
		} ) => {
			const failureMessage = __( 'Failed to reject suggestion.' );

			// Inline suggestions: reject restores the block's pre-suggestion
			// content for the marked attribute — a deletion keeps the text and
			// drops the marker, an addition removes the proposed text with its
			// marker. Resolve the target the way apply does (the metadata link
			// may be absent on a fresh load) and bypass the interceptor so the
			// change lands on the live block.
			const inlineOp = findInlineOp( payload?.operations );
			const located = inlineOp
				? resolveInlineTarget( clientId, commentId, inlineOp.attribute )
				: undefined;
			if ( inlineOp && located ) {
				const inlineTarget = located.clientId;
				/*
				 * Rejecting an addition removes its text, and with it every
				 * suggestion nested in it. Rejecting a formatting change
				 * restores the original captured at suggest time
				 * (`beforeHTML`), character by character.
				 */
				let effect: BlockResolution[ 'effect' ] | undefined;
				const landed = await decide(
					commentId,
					'rejected',
					{
						run: () => {
							const resolution = resolveSuggestionInBlock(
								selectBlockAttributes( inlineTarget ),
								{
									id: commentId,
									suggestionType: inlineTypeOf( inlineOp ),
									decision: 'reject',
									beforeHTML: liveBeforeHTML(
										commentId,
										inlineOp
									),
									formatDeltas: formatDeltasFor,
								}
							);
							effect = resolution.effect;
							// As on the apply path: a co-resident attribute
							// proposal lives in the marker and survives this.
							writeResolution( inlineTarget, resolution );
							reportBatched( effect );
						},
					},
					failureMessage
				);
				if ( landed && effect ) {
					reportLanded( effect );
				}
				return landed;
			}

			// A structural op undoes its live-block change (see
			// `planStructuralReject`); an attribute-set payload made no
			// live-block change, so only the proposal on the marker is
			// dropped.
			const structuralOp = findStructuralOp( payload?.operations );
			return decide(
				commentId,
				'rejected',
				{
					run: () => {
						if ( ! clientId ) {
							return;
						}
						/*
						 * A peer's decision can sync while the status is written
						 * and leave only other suggestions on the block. Those
						 * stay as they are, and the note is still rejected:
						 * nothing else can close it.
						 */
						const attributes = selectBlockAttributes( clientId );
						const marker = markerForNote( attributes, commentId );
						if (
							! marker ||
							( structuralOp &&
								marker.type !==
									STRUCTURAL_MARKER_TYPES[
										structuralOp.type
									] )
						) {
							return;
						}
						/*
						 * A suggestion nested on another author's made no change
						 * of its own to the block: rejecting it drops it and
						 * leaves the block's other suggestions as they are.
						 */
						const remaining = nestedMarkerFor(
							attributes,
							commentId
						)
							? withoutMarkerEntry(
									attributes?.metadata,
									commentId
								)
							: null;
						if ( remaining ) {
							requestInterceptorBypass( clientId );
							updateBlockAttributes( clientId, {
								metadata: remaining,
							} );
						} else if ( structuralOp ) {
							runPlan(
								planStructuralReject(
									structuralOp,
									clientId,
									registry.select( blockEditorStore )
								)
							);
						} else {
							/*
							 * An attribute-only suggestion lives entirely in the
							 * marker's proposal: the live block never took the
							 * proposed value, so there is nothing to roll back,
							 * but the proposal must go or it keeps rendering the
							 * rejected value.
							 */
							const clear = clearProposedAttributes( attributes );
							if ( clear ) {
								requestInterceptorBypass( clientId );
								updateBlockAttributes( clientId, clear );
							}
						}
					},
				},
				failureMessage
			);
		},
		[
			decide,
			selectBlockAttributes,
			resolveInlineTarget,
			runPlan,
			updateBlockAttributes,
			requestInterceptorBypass,
			registry,
			reportBatched,
			reportLanded,
			liveBeforeHTML,
			formatDeltasFor,
			writeResolution,
		]
	);

	/**
	 * Collect the OTHER pending suggestions that belong to the same
	 * replacement group as the one being resolved.
	 *
	 * A `replaceBlocks` — the block switcher's transform, "Group", a paste
	 * over a selection — is captured as a removal plus an insertion, and the
	 * interceptor stamps both halves with a shared `metadata.suggestion
	 * .groupId`. A deletion across blocks is grouped the same way: the
	 * rewritten first block and the removed ones. They are one logical change: accepting the insertion alone
	 * leaves the original block behind as a duplicate, and rejecting it alone
	 * leaves a hole where the original used to be. The group is resolved from
	 * the live tree rather than from the payload so it survives a reload,
	 * where every clientId in a stored payload is stale but the marker on each
	 * block still carries the group id and its own `metadata.noteId`.
	 *
	 * @param args           Arguments.
	 * @param args.commentId Comment being resolved.
	 * @param args.payload   Its parsed payload.
	 * @return Partner suggestions, or an empty array when this one is not
	 * grouped.
	 */
	const findGroupPartners = useCallback(
		( {
			commentId,
			payload,
		}: {
			commentId: number | string;
			payload?: SuggestionPayload | null;
		} ) => {
			const groupId = findGroupId( payload?.operations );
			if ( ! groupId ) {
				return [];
			}
			const partners: Array< {
				commentId: number | string;
				clientId: string;
				payload: SuggestionPayload | null;
			} > = [];
			const seen = new Set( [ String( commentId ) ] );
			const liveIds = selectClientIdsWithDescendants?.() ?? [];
			for ( const id of liveIds ) {
				const metadata = selectBlockAttributes( id )?.metadata;
				const marker = metadata?.suggestion as
					{ groupId?: string } | undefined;
				if ( marker?.groupId !== groupId ) {
					continue;
				}
				for ( const noteId of getNoteIdsFromMetadata( metadata ) ) {
					if ( seen.has( String( noteId ) ) ) {
						continue;
					}
					seen.add( String( noteId ) );
					const partner = store.getSuggestion( noteId );
					// Decided already, saved or not, or outdated.
					if ( ! isPendingStatus( partner?.status ?? PENDING ) ) {
						continue;
					}
					const partnerPayload = partner?.payload ?? null;
					if (
						findGroupId( partnerPayload?.operations ) !== groupId
					) {
						continue;
					}
					partners.push( {
						commentId: noteId,
						clientId: id,
						payload: partnerPayload,
					} );
				}
			}
			return partners;
		},
		[ selectClientIdsWithDescendants, selectBlockAttributes, store ]
	);

	/**
	 * The other copies of the changes being decided, still in the post and
	 * still pending, each with the rest of its group if it belongs to one.
	 * Copies a decision would ask about first are left for that.
	 *
	 * @param entries  The suggestions being decided.
	 * @param decision The decision.
	 * @return The copies to decide with them, and how many were left out.
	 */
	const findCopies = useCallback(
		( entries: DecisionArgs[], decision: SuggestionDecision ) => {
			const found: DecisionArgs[] = [];
			let leftOut = 0;
			const seen = new Set(
				entries.map( ( { commentId } ) => String( commentId ) )
			);
			for ( const { commentId } of entries ) {
				const note = store.getSuggestion( commentId );
				if ( ! note?.payload?.copyOf ) {
					continue;
				}
				for ( const copy of store.getPostSuggestions( note.postId ) ??
					[] ) {
					if (
						! copy.awaitingDecision ||
						seen.has( String( copy.id ) ) ||
						! isCopyOf( copy, note )
					) {
						continue;
					}
					const anchor = describePayloadAnchor( copy.payload );
					if (
						! anchor ||
						! isAnchorPresent(
							copy,
							anchor,
							getAnchorIndex(
								registry.select( blockEditorStore ),
								true
							)
						)
					) {
						continue;
					}
					const partners = findGroupPartners( {
						commentId: copy.id,
						payload: copy.payload,
					} ).filter(
						( partner ) => ! seen.has( String( partner.commentId ) )
					);
					const members = [
						{
							commentId: copy.id,
							clientId: resolveTarget( undefined, copy.id ),
							payload: copy.payload,
						},
						...partners,
					];
					const isRefused = members.some( ( member ) => {
						const memberNote: SuggestionNote | null | undefined =
							store.getSuggestion( member.commentId );
						return (
							! memberNote ||
							! isSameAuthor( memberNote, note ) ||
							isSuggestionDecisionInFlight(
								registry,
								member.commentId
							) ||
							( decision === 'applied' &&
								!! member.clientId &&
								hasAttributeConflict(
									selectBlockAttributes( member.clientId ) ??
										{},
									member.payload?.operations ?? []
								) )
						);
					} );
					if ( isRefused ) {
						leftOut++;
						continue;
					}
					for ( const member of members ) {
						seen.add( String( member.commentId ) );
						found.push( member );
					}
				}
			}
			return { copies: found, leftOut };
		},
		[
			registry,
			store,
			findGroupPartners,
			resolveTarget,
			selectBlockAttributes,
		]
	);

	/**
	 * Decide several suggestions together: every status is written, then
	 * every content change runs in one update, a group whole or not at all.
	 *
	 * @param decideOne           Applies or rejects one suggestion.
	 * @param entries             The suggestions, in the order their changes run.
	 * @param options             Options of `createDecisionBatch`, by comment id.
	 * @param options.groupOf     Group of each that belongs to one.
	 * @param options.hasWork     Whether one is still in the content.
	 * @param options.findProblem Why one can no longer be decided.
	 * @return Why each suggestion that is still open is, by comment id.
	 */
	const decideTogether = useCallback(
		async (
			decideOne: ( args: DecisionArgs ) => Promise< boolean >,
			entries: DecisionArgs[],
			options: Pick<
				Parameters<
					typeof createDecisionBatch< ProvisionalDecision >
				>[ 1 ],
				'groupOf' | 'hasWork' | 'findProblem'
			>
		) => {
			const open = new Map< string, string >();
			const entriesByKey = new Map(
				entries.map( ( entry ) => [ String( entry.commentId ), entry ] )
			);
			const keys = [ ...entriesByKey.keys() ];
			const batch = createDecisionBatch< ProvisionalDecision >( keys, {
				...options,
				write: async ( decisions ) => {
					const results =
						await store.setProvisionalDecisions( decisions );
					const records = results.flatMap(
						( { record } ) => record ?? []
					);
					// Loading a record renders its card. Input gets in
					// between, and before the canvas renders the commit.
					for (
						let start = 0;
						start < records.length;
						start += RECORDS_PER_UPDATE
					) {
						store.receiveNotes(
							records.slice( start, start + RECORDS_PER_UPDATE )
						);
						await new Promise( ( resolve ) =>
							setTimeout( resolve )
						);
					}
					return results;
				},
				commit: ( callback ) => {
					// Closes the level of any typing before the batch.
					markLastChangeAsPersistent();
					const before = getAnchorIndex(
						registry.select( blockEditorStore ),
						true
					);
					registry.batch( () => {
						callback();
						rememberRemovedByDecision(
							registry,
							before,
							keys.filter(
								( key ) => ! batch.unlanded.has( key )
							)
						);
						// Two changes to one text in a row count as typing,
						// which would leave the batch without an undo level.
						markLastChangeAsPersistent();
					} );
					const revisedNotes = [ ...revisedNotesRef.current ];
					revisedNotesRef.current.clear();
					for ( const [ noteId, payload ] of revisedNotes ) {
						updateRevisedNote( noteId, payload );
					}
				},
				snapshot: () => {
					const restoreBlocks = rememberBlocks( registry );
					const revisions: Array< Map< any, any > > = [
						rebasedOriginalsOf( registry ),
						revisedDeltasOf( registry ),
						revisedNotesRef.current,
					];
					const copies = revisions.map(
						( revision ) => new Map( revision )
					);
					return () => {
						restoreBlocks();
						revisions.forEach( ( revision, index ) => {
							revision.clear();
							copies[ index ].forEach( ( value, key ) =>
								revision.set( key, value )
							);
						} );
					};
				},
			} );
			batchRef.current = batch;
			const decideGuarded = withDecisionInFlight( registry, decideOne );
			try {
				await Promise.all(
					entries.map( async ( entry ) => {
						const key = String( entry.commentId );
						let landed: unknown = false;
						try {
							landed = await decideGuarded( entry );
						} catch ( error: any ) {
							batch.problems.set( key, error?.message );
						} finally {
							batch.done( key );
						}
						if ( ! landed ) {
							open.set(
								key,
								batch.problems.get( key ) ||
									__( 'The decision could not be saved.' )
							);
						}
					} )
				);
				// The server has these as decided; the post does not.
				if ( batch.unlanded.size ) {
					const reopened = await store.reopenNotes(
						[ ...batch.unlanded ].map(
							( key ) => entriesByKey.get( key )!.commentId
						)
					);
					store.receiveNotes(
						reopened.flatMap( ( { record } ) => record ?? [] )
					);
				}
			} finally {
				batchRef.current = null;
				// Undo brings the markers back as the notes describe them.
				for ( const key of keys ) {
					rebasedOriginalsOf( registry ).delete( key );
					revisedDeltasOf( registry ).delete( key );
				}
			}
			return open;
		},
		[ registry, store, markLastChangeAsPersistent, updateRevisedNote ]
	);

	/*
	 * Public apply / reject. The group is one change and one gesture, so its
	 * halves are decided together: none of the content changes until every
	 * status is saved, and then all of it does at once. A post saved in
	 * between never holds half a group, and when a half cannot be decided the
	 * whole group stays pending, with its blocks intact.
	 *
	 * The copies of a change shown in several blocks are decided with it, each
	 * on its own: one that cannot be decided stays open and holds up nothing.
	 *
	 * The gesture reports once, after every half has settled.
	 */
	const decideGroup = useCallback(
		async (
			decideOne: ( args: DecisionArgs ) => Promise< boolean >,
			decision: SuggestionDecision,
			args: DecisionArgs,
			message: string
		) => {
			if ( batchRef.current ) {
				return;
			}
			// Typing stays one undo level until the next change to the field, so
			// close it here or undo would take the suggestion back with the decision.
			markLastChangeAsPersistent();
			const members = [ args, ...findGroupPartners( args ) ];
			if (
				members.some( ( { commentId } ) =>
					isSuggestionDecisionInFlight( registry, commentId )
				)
			) {
				return;
			}
			const { copies, leftOut } = findCopies( members, decision );
			const entries = [ ...members, ...copies ];
			const pressed = String( args.commentId );
			const memberKeys = members.map( ( { commentId } ) =>
				String( commentId )
			);
			let openCopies = leftOut;
			let decided: unknown;
			if ( entries.length > 1 ) {
				const open = await decideTogether( decideOne, entries, {
					groupOf: new Map(
						entries.flatMap( ( { commentId, payload } ) => {
							const groupId = findGroupId( payload?.operations );
							return groupId
								? [ [ String( commentId ), groupId ] as const ]
								: [];
						} )
					),
					hasWork: ( key ) => {
						// A copy can go with a block an earlier change removed.
						const copy = copies.find(
							( { commentId } ) => String( commentId ) === key
						);
						const anchor = describePayloadAnchor( copy?.payload );
						return (
							! anchor ||
							isAnchorPresent(
								{ id: key },
								anchor,
								getAnchorIndex(
									registry.select( blockEditorStore ),
									true
								)
							)
						);
					},
					// The change stays open as a whole when the copy the
					// reviewer pressed cannot be decided.
					findProblem: ( key ) =>
						memberKeys.includes( key )
							? undefined
							: memberKeys
									.map( ( member ) =>
										batchRef.current?.problems.get( member )
									)
									.find( Boolean ),
				} );
				decided = ! open.has( pressed );
				openCopies += copies.filter( ( { commentId } ) =>
					open.has( String( commentId ) )
				).length;
				if ( ! decided ) {
					createNotice( 'error', open.get( pressed )!, {
						type: 'snackbar',
						isDismissible: true,
					} );
				}
			} else {
				decided = await withDecisionInFlight(
					registry,
					decideOne
				)( args );
			}
			if ( decided ) {
				createNotice( 'success', message, {
					type: 'snackbar',
					isDismissible: true,
				} );
				if ( openCopies ) {
					createNotice(
						'warning',
						__(
							'This change also shows in another block, where it is still pending.'
						),
						{ type: 'snackbar', isDismissible: true }
					);
				}
			}
		},
		[
			registry,
			findGroupPartners,
			findCopies,
			decideTogether,
			createNotice,
			markLastChangeAsPersistent,
		]
	);

	const applySuggestion = useCallback(
		( args: DecisionArgs ) =>
			decideGroup(
				applyOneSuggestion,
				'applied',
				args,
				__( 'Suggestion accepted.' )
			),
		[ decideGroup, applyOneSuggestion ]
	);

	const rejectSuggestion = useCallback(
		( args: DecisionArgs ) =>
			decideGroup(
				rejectOneSuggestion,
				'rejected',
				args,
				__( 'Suggestion rejected.' )
			),
		[ decideGroup, rejectOneSuggestion ]
	);

	/**
	 * Decide every suggestion in a list as one gesture, through the same code
	 * as a single decision.
	 *
	 * The order is fixed: suggestions are accepted oldest first and rejected
	 * newest first, so a reject takes changes back in the reverse of the order
	 * they were made. A suggestion that another one in the batch leaves with
	 * nothing to change (a deletion inside a rejected addition) takes the same
	 * decision as the rest.
	 *
	 * What a single decision would ask about or refuse stays pending and is
	 * returned as skipped: a block changed since the suggestion was made, a
	 * value that is not allowed, a suggestion that is no longer in the post, or
	 * a status that could not be saved. A group is skipped as a whole.
	 *
	 * @param decision The decision.
	 * @param threads  Pending suggestion threads, with their `blockClientId`.
	 * @return How many were decided, and the skipped ones with the reason.
	 */
	const decideAll = useCallback(
		async (
			decision: SuggestionDecision,
			threads: any[]
		): Promise< {
			decided: number;
			skipped: Array< { thread: any; reason: string } >;
		} > => {
			if ( batchRef.current ) {
				return { decided: 0, skipped: [] };
			}
			const accepts = decision === 'applied';
			const skipped = new Map< string, string >();
			const groupOf = new Map< string, string >();
			const blockEditor = registry.select( blockEditorStore );
			// Why accepting a suggestion cannot go ahead without asking.
			const findProblem = ( thread: any ) => {
				if ( ! accepts ) {
					return undefined;
				}
				const anchor = describeAnchor( thread );
				if (
					anchor &&
					! isAnchorPresent(
						thread,
						anchor,
						getAnchorIndex( blockEditor, true )
					)
				) {
					return __( 'This suggestion is no longer in the post.' );
				}
				const operations =
					getSuggestionNote( thread )?.payload?.operations;
				return operations &&
					thread.blockClientId &&
					hasAttributeConflict(
						selectBlockAttributes( thread.blockClientId ) ?? {},
						operations
					)
					? changedSinceReason()
					: undefined;
			};
			const ordered = [ ...threads ].sort( ( a, b ) =>
				accepts ? a.id - b.id : b.id - a.id
			);
			for ( const thread of ordered ) {
				const key = String( thread.id );
				const groupId = findGroupId(
					getSuggestionNote( thread )?.payload?.operations
				);
				if ( groupId ) {
					groupOf.set( key, groupId );
				}
				const problem = findProblem( thread );
				if ( problem ) {
					skipped.set( key, problem );
				}
			}
			// One change made of several suggestions is decided whole.
			for ( const [ key, group ] of groupOf ) {
				const reason = skipped.get( key );
				if ( reason === undefined ) {
					continue;
				}
				for ( const [ member, memberGroup ] of groupOf ) {
					if ( memberGroup === group && ! skipped.has( member ) ) {
						skipped.set( member, reason );
					}
				}
			}
			const queue = ordered.filter(
				( thread ) => ! skipped.has( String( thread.id ) )
			);
			if ( queue.length ) {
				const threadsByKey = new Map(
					queue.map( ( thread ) => [ String( thread.id ), thread ] )
				);
				const earlier = getAnchorIndex( blockEditor, true );
				const open = await decideTogether(
					accepts ? applyOneSuggestion : rejectOneSuggestion,
					queue.map( ( thread ) => ( {
						commentId: thread.id,
						clientId: thread.blockClientId ?? undefined,
						payload: getSuggestionNote( thread )?.payload ?? null,
					} ) ),
					{
						groupOf: new Map(
							[ ...groupOf ].filter(
								( [ key ] ) => ! skipped.has( key )
							)
						),
						hasWork: ( key ) => {
							const thread = threadsByKey.get( key );
							const anchor = describeAnchor( thread );
							return (
								! anchor ||
								isAnchorStillPresent(
									blockEditor,
									thread,
									anchor,
									earlier
								)
							);
						},
						findProblem: ( key ) =>
							findProblem( threadsByKey.get( key ) ),
					}
				);
				open.forEach( ( reason, key ) => skipped.set( key, reason ) );
			}
			return {
				decided: ordered.length - skipped.size,
				// One that the others took out of the post is not open.
				skipped: ordered
					.filter(
						( thread ) =>
							skipped.has( String( thread.id ) ) &&
							! isRemovedByDecision(
								registry,
								blockEditor,
								thread
							)
					)
					.map( ( thread ) => ( {
						thread,
						reason: skipped.get( String( thread.id ) )!,
					} ) ),
			};
		},
		[
			registry,
			selectBlockAttributes,
			applyOneSuggestion,
			rejectOneSuggestion,
			decideTogether,
		]
	);

	return { applySuggestion, rejectSuggestion, decideAll };
}
