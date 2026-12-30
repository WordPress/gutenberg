import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useState } from '@wordpress/element';
import {
	__experimentalConfirmDialog as ConfirmDialog,
	Button as WCButton,
} from '@wordpress/components';
import { Stack, Text } from '@wordpress/ui';
import { useRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { check, closeSmall } from '@wordpress/icons';
import {
	findGroupId,
	hasAttributeConflict,
	useSuggestionsProvider,
} from '../suggestion-mode';
import SuggestionSummary from '../suggestion-mode/suggestion-summary';
import { isSuggestionModeEnabled } from '../suggestion-mode/gate';
import { structuralOperationText } from '../suggestion-mode/operations';
import { readSuggestionMarkers } from '../suggestion-mode/marker';
import { payloadFromContent } from '../suggestion-mode/payload-from-content';
import {
	describeAnchor,
	useSuggestionAnchorPresent,
} from '../suggestion-mode/anchor-index';
import {
	APPLIED,
	OUTDATED,
	PENDING,
	REJECTED,
	getDecision,
	isPendingStatus,
	isProvisionalStatus,
} from '../suggestion-mode/suggestion-status';
import {
	getSuggestionNote,
	useSuggestionStore,
} from '../suggestion-mode/suggestion-store';
import {
	SUGGESTION_TYPE_ADDITION,
	SUGGESTION_TYPE_DELETION,
	SUGGESTION_TYPE_FORMAT,
	SUGGESTION_TYPE_REPLACEMENT,
	findAdditionFormatting,
	findSuggestionText,
	suggestionRelations,
	suggestionsEmptiedBy,
} from '../inline-suggestions';
import {
	blockSuggestionContextLines,
	suggestionContextLines,
} from './suggestion-context';
import SuggestionSizeNotice from './suggestion-size-notice';

const EMPTY_ARRAY: Array< string | null > = [];
const EMPTY_LINES: string[] = [];

/*
 * How long a pending suggestion's anchor has to stay absent before the note
 * reads as having lost it. A note can be listed a moment before its marker
 * lands (the suggester's own write, a peer's sync).
 */
const ANCHOR_MISSING_GRACE_MS = 500;

const STRUCTURAL_OP_TYPES = new Set( [
	'block-insert-after',
	'block-remove',
	'block-move',
] );

/**
 * How a suggestion note presents, from its status and whether the loaded
 * content still carries the suggestion:
 *
 * - `pending`: awaiting a decision; Accept and Reject.
 * - `pending-again`: decided in an editor that never saved the post, so the
 *   suggestion is still there; Accept and Reject, with a hint.
 * - `unsaved`: decided here, waiting for the post to be saved.
 * - `mismatched`: decided, but the saved post holds what the other decision
 *   leaves, because someone who decided the opposite saved it; Reopen.
 * - `stuck`: final, yet the post still carries the suggestion (left by an
 *   editor from before decisions were saved with the post); Accept again,
 *   Reject again and Reopen.
 * - `resolved`: final, and the post reflects it; no way back.
 * - `outdated`: someone else's save removed the suggestion before anyone
 *   decided; Reopen.
 */
type SuggestionPresentation =
	| 'pending'
	| 'pending-again'
	| 'unsaved'
	| 'mismatched'
	| 'stuck'
	| 'resolved'
	| 'outdated';

/**
 * Whether the loaded content still carries a suggestion. One whose payload
 * can't be read is looked up by its marker.
 *
 * @param thread The note thread.
 * @return True or false, or null when it can't be told.
 */
function useAnchorPresent( thread: any ): boolean | null {
	const note = getSuggestionNote( thread );
	const isUnreadable = !! note?.isSuggestion && ! note.payload;
	const payloadAnchorPresent = useSuggestionAnchorPresent( thread );
	const isMarkerPresent = useSelect(
		( select ) =>
			isUnreadable &&
			!! payloadFromContent(
				select( blockEditorStore ),
				thread.id,
				thread.blockClientId
			),
		[ isUnreadable, thread?.id, thread?.blockClientId ]
	);
	return payloadAnchorPresent ?? ( isMarkerPresent || null );
}

/**
 * Whether a suggestion's decision is saved and its marker is gone from the
 * post. Reopening it would leave nothing to accept.
 *
 * @param thread The note thread.
 * @return True when the decision is settled.
 */
export function useIsSuggestionSettled( thread: any ): boolean {
	const note = getSuggestionNote( thread );
	const stillProposed = useAnchorPresent( thread ) === true;
	return (
		!! note?.isSuggestion &&
		( note.status === APPLIED || note.status === REJECTED ) &&
		! stillProposed
	);
}

/**
 * Shared accept/reject wiring for a note that carries a suggestion payload.
 * `Note` calls it once and hands the result to both the header icon buttons
 * and the body, so their state never diverges and each note pays for one
 * block-editor subscription rather than two.
 *
 * @param thread The note thread.
 * @return Controls, or null if the thread is not a suggestion.
 */
export function useSuggestionDecision( thread: any ) {
	const store = useSuggestionStore();
	const note = getSuggestionNote( thread );
	const payload = note?.payload ?? null;
	// Written by a newer editor, or malformed: it can only be rejected.
	const isUnreadable = !! note?.isSuggestion && ! payload;
	const registry = useRegistry();
	const anchorPresent = useAnchorPresent( thread );
	/*
	 * Whether the post still carries the suggestion, so a decision on it did
	 * not reach the content.
	 */
	const stillProposed = anchorPresent === true;
	const [ isAnchorSettledMissing, setIsAnchorSettledMissing ] =
		useState( false );
	useEffect( () => {
		if ( anchorPresent !== false ) {
			setIsAnchorSettledMissing( false );
			return;
		}
		const timer = setTimeout(
			() => setIsAnchorSettledMissing( true ),
			ANCHOR_MISSING_GRACE_MS
		);
		return () => clearTimeout( timer );
	}, [ anchorPresent ] );
	const { applySuggestion, rejectSuggestion } = useSuggestionsProvider();
	const [ busy, setBusy ] = useState( false );
	const [ showStaleDialog, setShowStaleDialog ] = useState( false );

	/*
	 * Where this suggestion sits among others in its block - inside
	 * someone's addition, or holding others' suggestions - and what
	 * rejecting it would do to them. Derived from the markers on read, like
	 * the summary text.
	 */
	const contextLines = useSelect(
		( select ) => {
			// Reject is offered for as long as the post carries the suggestion.
			const isDecided =
				! isPendingStatus( note?.status ?? PENDING ) && ! stillProposed;
			const inlineOp = payload?.operations?.find(
				( op: any ) => op.type === 'inline-suggestion' && op.attribute
			);
			if ( ! thread?.blockClientId ) {
				return EMPTY_LINES;
			}
			const attributes = select( blockEditorStore ).getBlockAttributes(
				thread.blockClientId
			);
			// A block suggestion sharing its block with other authors'.
			if ( ! inlineOp ) {
				const blockLines = blockSuggestionContextLines( {
					markers: readSuggestionMarkers( attributes ),
					noteId: String( thread.id ),
					nameOf: ( noteId ) =>
						store.getSuggestion( Number( noteId ) )?.authorName ||
						undefined,
					isResolved: isDecided,
				} );
				return blockLines.length ? blockLines : EMPTY_LINES;
			}
			const value = attributes?.[ inlineOp.attribute ];
			const relations = suggestionRelations( value, thread.id );
			// An addition holding only this one's text goes with it.
			const canEmpty =
				relations.children.length + relations.parents.length > 0 &&
				( inlineOp.suggestionType === SUGGESTION_TYPE_ADDITION ||
					inlineOp.suggestionType === SUGGESTION_TYPE_REPLACEMENT );
			const emptiedCount = canEmpty
				? suggestionsEmptiedBy( value, {
						id: thread.id,
						suggestionType: inlineOp.suggestionType,
						decision: 'reject',
					} ).length
				: 0;
			const lines = suggestionContextLines( {
				relations,
				emptiedCount,
				nameOf: ( noteId ) =>
					store.getSuggestion( Number( noteId ) )?.authorName ||
					undefined,
				isResolved: isDecided,
			} );
			return lines.length ? lines : EMPTY_LINES;
		},
		[ payload, thread, note, store, stillProposed ]
	);

	const decidedBy = note?.decidedBy ?? 0;
	/*
	 * A conflict is checked per attribute, not from the post's
	 * `modified_gmt`: every auto-saved suggestion bumps that, so a post-level
	 * compare would flag nearly every suggestion as stale.
	 */
	const { blockExists, hasConflict, deciderName } = useSelect(
		( select ) => {
			const core: any = select( coreStore );
			const name = decidedBy
				? core.getEntityRecord( 'root', 'user', decidedBy, {
						context: 'view',
					} )?.name
				: undefined;
			const deciderLabel =
				decidedBy && decidedBy === core.getCurrentUser()?.id
					? null
					: name;
			const { getBlock, getBlockAttributes } = select( blockEditorStore );
			const currentAttributes = thread?.blockClientId
				? getBlockAttributes( thread.blockClientId )
				: null;
			return {
				blockExists: thread?.blockClientId
					? !! getBlock( thread.blockClientId )
					: false,
				hasConflict:
					!! payload &&
					!! currentAttributes &&
					hasAttributeConflict(
						currentAttributes,
						payload.operations
					),
				deciderName: deciderLabel,
			};
		},
		[ thread?.blockClientId, payload, decidedBy ]
	);

	if ( ! payload && ! isUnreadable ) {
		return null;
	}

	const suggestionStatus = note?.status ?? PENDING;
	const decision = getDecision( suggestionStatus );
	let presentation: SuggestionPresentation = 'pending';
	if ( suggestionStatus === OUTDATED ) {
		presentation = 'outdated';
	} else if ( isProvisionalStatus( suggestionStatus ) ) {
		if ( stillProposed ) {
			presentation = 'pending-again';
		} else {
			presentation = note?.isMismatched ? 'mismatched' : 'unsaved';
		}
	} else if ( ! isPendingStatus( suggestionStatus ) ) {
		// Not while a decision is landing: its status is written first.
		presentation = stillProposed && ! busy ? 'stuck' : 'resolved';
	}
	const isResolved =
		presentation !== 'pending' && presentation !== 'pending-again';

	// A block-switcher transform (any `replaceBlocks`) is captured as a
	// removal plus an insertion, and a deletion across blocks as a rewrite
	// plus removals, stamped with a shared group id. Either decision
	// resolves them all, so say so — a reviewer who accepts one card and
	// watches the others resolve on their own is owed the explanation.
	const isGrouped = !! findGroupId( payload?.operations );

	const runDecision = async (
		decide: typeof applySuggestion | typeof rejectSuggestion,
		decidedPayload = payload
	) => {
		setBusy( true );
		try {
			await decide( {
				commentId: thread.id,
				clientId: thread.blockClientId,
				payload: decidedPayload,
			} );
		} catch {
			// Notice surfaced by the provider.
		} finally {
			setBusy( false );
		}
	};
	const runApply = () => runDecision( applySuggestion );

	const onApplyClick = () => {
		if ( hasConflict ) {
			setShowStaleDialog( true );
			return;
		}
		runApply();
	};

	const onReject = () =>
		runDecision(
			rejectSuggestion,
			isUnreadable
				? payloadFromContent(
						registry.select( blockEditorStore ),
						thread.id,
						thread.blockClientId
					)
				: payload
		);

	// Derive the disabled state and its reason from ONE predicate so the
	// button and the explanatory text can't disagree. A thread without a
	// resolved blockClientId has no live target either.
	const isTargetMissing = ! thread?.blockClientId || ! blockExists;
	/*
	 * A pending note whose suggestion is not in the content, left by an
	 * editor that closed before saving it or by a writer that never placed
	 * it. There is nothing to accept; Reject still closes the note.
	 */
	const isAnchorMissing =
		! isTargetMissing &&
		presentation === 'pending' &&
		isAnchorSettledMissing;
	const applyDisabled =
		busy || isUnreadable || isTargetMissing || isAnchorMissing;
	let applyDisabledReason;
	if ( isUnreadable ) {
		applyDisabledReason = __(
			"This suggestion can't be shown. It may have been made in a newer version of the editor. You can only reject it."
		);
	} else if ( isTargetMissing ) {
		applyDisabledReason = __( 'Target block has been deleted.' );
	} else if ( isAnchorMissing ) {
		applyDisabledReason = __(
			'This suggestion is no longer in the post. Reject it to close the note.'
		);
	}

	return {
		payload,
		isUnreadable,
		suggestionStatus,
		decision,
		presentation,
		deciderName,
		anchorKind: describeAnchor( thread ),
		isResolved,
		isGrouped,
		contextLines,
		busy,
		onApplyClick,
		onReject,
		applyDisabled,
		applyDisabledReason,
		showStaleDialog,
		dismissStaleDialog: () => setShowStaleDialog( false ),
		confirmStaleApply: () => {
			setShowStaleDialog( false );
			runApply();
		},
	};
}

type SuggestionDecision = NonNullable<
	ReturnType< typeof useSuggestionDecision >
>;

/**
 * Header-slot icon buttons (check and close) for accepting or rejecting a
 * suggestion. Rendered inline with the note's author info so the decision
 * affordance is always in view, even when the thread is long.
 *
 * @param props          Props.
 * @param props.decision Controls from `useSuggestionDecision`.
 */
export function SuggestionActionButtons( {
	decision,
}: {
	decision: SuggestionDecision | null;
} ) {
	// Without the experiment the capture and the save pass that a decision
	// relies on do not run, so there is nothing to decide with.
	if ( ! decision || decision.isResolved || ! isSuggestionModeEnabled() ) {
		return null;
	}

	return (
		<Stack
			direction="row"
			justify="flex-end"
			className="editor-collab-sidebar-panel__suggestion-header-actions"
			onClick={ ( event ) => {
				// Keep the click from bubbling into the thread's expand/
				// collapse handler — the icon button is its own affordance.
				event.stopPropagation();
			} }
		>
			{ ! decision.isUnreadable && (
				<WCButton
					size="small"
					icon={ check }
					label={ __( 'Accept suggestion' ) }
					showTooltip
					disabled={ decision.applyDisabled }
					accessibleWhenDisabled
					onClick={ decision.onApplyClick }
				/>
			) }
			<WCButton
				size="small"
				icon={ closeSmall }
				label={ __( 'Reject suggestion' ) }
				showTooltip
				disabled={ decision.busy }
				accessibleWhenDisabled
				onClick={ decision.onReject }
			/>
		</Stack>
	);
}

/**
 * Render a suggestion's summary, resolving inline-suggestion marker text from
 * the linked block's live content first.
 *
 * An inline suggestion (Option B) stores no before/after text in its payload —
 * the proposed words live in the in-content `<mark>` marker, so its text is
 * derived on read (`findSuggestionText`) the same way the canvas decoration
 * derives the marker's range. Resolution happens inside `useSelect` so the
 * summary tracks the marker as contiguous typing grows it, then the enriched
 * operations feed the pure `summarizeOperations`. Threads with no inline op
 * (structural or whole-attribute suggestions) pass through untouched.
 *
 * @param props            Props.
 * @param props.thread     The note thread.
 * @param props.operations Suggestion operations.
 * @param props.blockName  Name of the block the suggestion changes.
 */
function ResolvedSuggestionSummary( {
	thread,
	operations,
	blockName,
}: {
	thread: any;
	operations: any[];
	blockName?: string;
} ) {
	// Select only the marker texts: `useSelect` compares arrays element by
	// element, so strings stay equal across unrelated store updates where
	// freshly mapped op objects would re-render every note per keystroke.
	const markerTexts = useSelect(
		( select ) => {
			if ( ! thread?.blockClientId ) {
				return EMPTY_ARRAY;
			}
			const attributes = select( blockEditorStore ).getBlockAttributes(
				thread.blockClientId
			);
			if ( ! attributes ) {
				return EMPTY_ARRAY;
			}
			/*
			 * Four entries per op, kept flat so the comparison stays per
			 * string: the text the op proposes, then (for a replacement,
			 * whose one id also marks the replaced run) the replaced text,
			 * then the proposed text's formatting as a before and after pair.
			 */
			return operations.flatMap( ( op: any ) => {
				if (
					op.type !== 'inline-suggestion' ||
					! op.attribute ||
					op.text
				) {
					return [ null, null, null, null ];
				}
				const value = attributes[ op.attribute ];
				if ( op.suggestionType === SUGGESTION_TYPE_FORMAT ) {
					return [
						findSuggestionText( value, thread.id ),
						null,
						null,
						null,
					];
				}
				const formatting = findAdditionFormatting( value, thread.id );
				const isReplacement =
					op.suggestionType === SUGGESTION_TYPE_REPLACEMENT;
				return [
					findSuggestionText(
						value,
						thread.id,
						isReplacement ? SUGGESTION_TYPE_ADDITION : undefined
					),
					isReplacement
						? findSuggestionText(
								value,
								thread.id,
								SUGGESTION_TYPE_DELETION
							)
						: null,
					formatting?.beforeHTML ?? null,
					formatting?.afterHTML ?? null,
				];
			} );
		},
		[ operations, thread?.blockClientId, thread?.id ]
	);
	/*
	 * A structural op is named by its block's text: the live block's first,
	 * which tracks typing into an inserted block, then the excerpt the
	 * payload carries for when the block is gone.
	 */
	const blockTexts = useSelect(
		( select ) => {
			if (
				! operations.some( ( op: any ) =>
					STRUCTURAL_OP_TYPES.has( op.type )
				)
			) {
				return EMPTY_ARRAY;
			}
			const { getBlockAttributes } = select( blockEditorStore );
			return operations.map( ( op: any ) => {
				if ( ! STRUCTURAL_OP_TYPES.has( op.type ) ) {
					return null;
				}
				// `op.clientId` is session-local and goes stale on reload;
				// the thread's block id is resolved from block metadata.
				const liveAttributes =
					( op.clientId && getBlockAttributes( op.clientId ) ) ||
					( thread?.blockClientId &&
						getBlockAttributes( thread.blockClientId ) ) ||
					null;
				return structuralOperationText( op, liveAttributes );
			} );
		},
		[ operations, thread?.blockClientId ]
	);
	const resolvedOperations = useMemo(
		() =>
			operations.map( ( op: any, index: number ) => {
				// A decided suggestion has no marker left; the payload
				// recorded what it said.
				const text =
					markerTexts[ index * 4 ] ||
					blockTexts[ index ] ||
					op.decidedText ||
					null;
				const deletedText =
					markerTexts[ index * 4 + 1 ] || op.decidedDeletedText;
				const textAfterHTML = markerTexts[ index * 4 + 3 ];
				if ( ! text && ! deletedText ) {
					return op;
				}
				return {
					...op,
					...( text && { text } ),
					...( deletedText && { deletedText } ),
					...( textAfterHTML && {
						textBeforeHTML: markerTexts[ index * 4 + 2 ] ?? '',
						textAfterHTML,
					} ),
				};
			} ),
		[ operations, markerTexts, blockTexts ]
	);

	return (
		<SuggestionSummary
			operations={ resolvedOperations }
			blockName={ blockName }
		/>
	);
}

/**
 * Why an outdated suggestion no longer applies, by what held it.
 *
 * @param anchor Anchor descriptor of the note, if any.
 * @return The label.
 */
function outdatedLabel( anchor: ReturnType< typeof describeAnchor > ) {
	if ( anchor?.kind === 'structural' ) {
		return anchor.pendingType === 'pending-attributes'
			? __( 'No longer applies - the block changed.' )
			: __( 'No longer applies - the block was removed.' );
	}
	return __( 'No longer applies - the text was removed.' );
}

/**
 * The hint on a decision that was made but never saved with the post.
 *
 * @param decision    The decision.
 * @param deciderName Who made it, `null` for the current user, or undefined
 *                    while unknown.
 * @return The hint.
 */
function notSavedHint(
	decision: ReturnType< typeof getDecision >,
	deciderName: string | null | undefined
) {
	if ( deciderName === null ) {
		return decision === REJECTED
			? __( 'You rejected this suggestion, but the post was not saved.' )
			: __( 'You accepted this suggestion, but the post was not saved.' );
	}
	if ( deciderName && decision === REJECTED ) {
		return sprintf(
			// translators: %s: name of the user who rejected the suggestion.
			__( '%s rejected this suggestion, but the post was not saved.' ),
			deciderName
		);
	}
	if ( deciderName ) {
		return sprintf(
			// translators: %s: name of the user who accepted the suggestion.
			__( '%s accepted this suggestion, but the post was not saved.' ),
			deciderName
		);
	}
	return decision === REJECTED
		? __( 'This suggestion was rejected, but the post was not saved.' )
		: __( 'This suggestion was accepted, but the post was not saved.' );
}

/**
 * Body for a note that carries a suggestion payload: the compact
 * Add/Delete/Formatting summary and a status label if applicable.
 * Accept/Reject live in the header slot via `SuggestionActionButtons`; both
 * read the one `decision` object `Note` owns. A note
 * whose final decision never reached the post, or that is outdated, offers
 * its way back here.
 *
 * @param props          Props.
 * @param props.thread   The note thread.
 * @param props.decision Controls from `useSuggestionDecision`.
 * @param props.onReopen Puts the note back to awaiting a decision.
 */
export default function SuggestionActions( {
	thread,
	decision,
	onReopen,
}: {
	thread: any;
	decision: SuggestionDecision | null;
	onReopen?: () => void;
} ) {
	if ( ! decision ) {
		return null;
	}

	const {
		payload,
		presentation,
		isResolved,
		isGrouped,
		contextLines,
		applyDisabledReason,
	} = decision;
	const decisionLabel =
		decision.decision === REJECTED ? __( 'Rejected' ) : __( 'Accepted' );

	let status: string | null = null;
	let hint: string | null = null;
	if ( presentation === 'pending-again' ) {
		hint = notSavedHint( decision.decision, decision.deciderName );
	} else if ( presentation === 'unsaved' ) {
		status = decisionLabel;
		hint = __( 'Save the post to keep this decision.' );
	} else if ( presentation === 'mismatched' ) {
		status =
			decision.decision === REJECTED
				? __( 'Rejected, but the saved post has the change.' )
				: __(
						'Accepted, but the saved post does not have the change.'
					);
		hint = __( 'Edit the post to match, or reopen the suggestion.' );
	} else if ( presentation === 'stuck' ) {
		status =
			decision.decision === REJECTED
				? __( 'Rejected, but the suggestion is still in the post.' )
				: __( 'Accepted, but the change is not in the post.' );
	} else if ( presentation === 'resolved' ) {
		status = decisionLabel;
	} else if ( presentation === 'outdated' ) {
		status = outdatedLabel( decision.anchorKind );
	}

	const canDecide = isSuggestionModeEnabled();
	const canReopen =
		canDecide &&
		!! onReopen &&
		( presentation === 'stuck' ||
			presentation === 'mismatched' ||
			presentation === 'outdated' );

	return (
		<Stack
			direction="column"
			gap="sm"
			className="editor-collab-sidebar-panel__suggestion"
		>
			{ payload && (
				<ResolvedSuggestionSummary
					thread={ thread }
					operations={ payload.operations }
					blockName={ payload.blockName }
				/>
			) }
			{ ! isResolved && <SuggestionSizeNotice thread={ thread } /> }
			{ contextLines.map( ( line ) => (
				<Text
					key={ line }
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status editor-collab-sidebar-panel__suggestion-context"
				>
					{ line }
				</Text>
			) ) }
			{ ! isResolved && isGrouped && (
				<Text
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status editor-collab-sidebar-panel__suggestion-group-hint"
				>
					{ __(
						'Part of one block change. Its suggestions resolve together.'
					) }
				</Text>
			) }
			{ status && (
				<Text
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status"
				>
					{ status }
				</Text>
			) }
			{ hint && (
				<Text
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status"
				>
					{ hint }
				</Text>
			) }
			{ ! canDecide && ! isResolved && (
				<Text
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status"
				>
					{ __(
						'Turn on the Suggestion Mode experiment to accept or reject this suggestion.'
					) }
				</Text>
			) }
			{ canDecide && ! isResolved && applyDisabledReason && (
				<Text
					variant="body-sm"
					className="editor-collab-sidebar-panel__suggestion-status"
				>
					{ applyDisabledReason }
				</Text>
			) }
			{ canDecide && ( presentation === 'stuck' || canReopen ) && (
				<Stack
					direction="row"
					gap="sm"
					wrap="wrap"
					onClick={ ( event ) => {
						// Keep the click from toggling the thread.
						event.stopPropagation();
					} }
				>
					{ presentation === 'stuck' && (
						<>
							{ ! decision.isUnreadable && (
								<WCButton
									variant="secondary"
									size="compact"
									disabled={ decision.applyDisabled }
									accessibleWhenDisabled
									onClick={ decision.onApplyClick }
								>
									{ __( 'Accept again' ) }
								</WCButton>
							) }
							<WCButton
								variant="secondary"
								size="compact"
								disabled={ decision.busy }
								accessibleWhenDisabled
								onClick={ decision.onReject }
							>
								{ __( 'Reject again' ) }
							</WCButton>
						</>
					) }
					{ canReopen && (
						<WCButton
							variant="tertiary"
							size="compact"
							disabled={ decision.busy }
							accessibleWhenDisabled
							onClick={ onReopen }
						>
							{ __( 'Reopen' ) }
						</WCButton>
					) }
				</Stack>
			) }
			{ /*
				Here rather than beside the header buttons: those are gone once
				a decision is made, and "Accept again" opens it too.
			*/ }
			{ decision.showStaleDialog && (
				<ConfirmDialog
					isOpen
					onConfirm={ decision.confirmStaleApply }
					onCancel={ decision.dismissStaleDialog }
					confirmButtonText={ __( 'Accept anyway' ) }
				>
					{ __(
						'This block has changed since the suggestion was made. Accepting it will overwrite the newer edit. Continue?'
					) }
				</ConfirmDialog>
			) }
		</Stack>
	);
}
