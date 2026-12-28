import { __, _n, sprintf } from '@wordpress/i18n';
import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import type { ReactNode, RefObject } from 'react';
import {
	__experimentalConfirmDialog as ConfirmDialog,
	Button as WCButton,
} from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { decodeEntities } from '@wordpress/html-entities';
import { store as noticesStore } from '@wordpress/notices';
import {
	summarizeOperations,
	useSuggestionsProvider,
} from '../suggestion-mode';
import { snapshotDecidedPayload } from '../suggestion-mode/decision-snapshot';
import { isSuggestionModeEnabled } from '../suggestion-mode/gate';
import { isRemovedByDecision } from '../suggestion-mode/removed-by-decision';
import type { SuggestionDecision } from '../suggestion-mode/suggestion-status';
import { getSuggestionNote } from '../suggestion-mode/suggestion-store';
import type { ThreadRecord } from './hooks';

/** Suggestions a notice names before it counts the rest. */
const MAX_NAMED = 5;

/**
 * Name a suggestion the way its card does, with its author.
 *
 * @param blockEditor Block editor selectors.
 * @param thread      The note thread.
 * @return For example `Jane Doe, Delete: “30 days”`.
 */
function describeSuggestion( blockEditor: any, thread: ThreadRecord ) {
	const payload = getSuggestionNote( thread )?.payload;
	const summary = summarizeOperations(
		snapshotDecidedPayload( blockEditor, thread.id, payload )?.operations ??
			payload?.operations,
		{ blockName: payload?.blockName }
	)
		.map( ( { label, value } ) => `${ label } ${ value }`.trim() )
		.join( ', ' );
	return [ decodeEntities( thread.author_name ?? '' ), summary ]
		.filter( Boolean )
		.join( ', ' );
}

/**
 * The row of buttons, which says whether the focus was in it as it goes.
 *
 * @param props          Props.
 * @param props.children The buttons.
 * @param props.onRemove Called just before the row is removed.
 */
function BulkActionsBar( {
	children,
	onRemove,
}: {
	children: ReactNode;
	onRemove: ( hadFocus: boolean ) => void;
} ) {
	const ref = useRef< HTMLDivElement >( null );
	const onRemoveRef = useRef( onRemove );
	useLayoutEffect( () => {
		onRemoveRef.current = onRemove;
	} );
	// The cleanup runs while the row is still in the document.
	useLayoutEffect( () => {
		const bar = ref.current;
		return () =>
			onRemoveRef.current(
				!! bar?.contains( bar.ownerDocument.activeElement )
			);
	}, [] );
	return (
		<Stack
			ref={ ref }
			className="editor-collab-sidebar-bulk-actions"
			direction="row"
			gap="sm"
		>
			{ children }
		</Stack>
	);
}

/**
 * Buttons that accept or reject every open suggestion on the post.
 *
 * They act on all of them, whatever the search and filter above show, and the
 * dialog says how many that is.
 *
 * @param props            Props.
 * @param props.notes      Every note thread on the post.
 * @param props.sidebarRef The list of notes, which takes the focus when the
 *                         buttons go.
 */
export function SuggestionBulkActions( {
	notes,
	sidebarRef,
}: {
	notes: ThreadRecord[];
	sidebarRef: RefObject< HTMLElement | null >;
} ) {
	const registry = useRegistry();
	const { decideAll } = useSuggestionsProvider();
	const { createNotice, removeNotice } = useDispatch( noticesStore );
	const [ asking, setAsking ] = useState< SuggestionDecision | null >( null );
	const [ busy, setBusy ] = useState< SuggestionDecision | null >( null );

	const pending = useSelect(
		( select ) => {
			const blockEditor = select( blockEditorStore );
			return notes.filter( ( thread ) => {
				const note = getSuggestionNote( thread );
				// An open comment awaits a decision by its status alone.
				return (
					thread.parent === 0 &&
					note?.isSuggestion &&
					note.awaitingDecision &&
					! isRemovedByDecision( registry, blockEditor, thread )
				);
			} );
		},
		[ notes, registry ]
	);
	const isShown = pending.length > 0 || !! busy;
	const hadFocusRef = useRef( false );
	/*
	 * Once nothing is left to decide the buttons go, and the focus with them:
	 * with the last decision, or later, when the notes are read again and turn
	 * out decided. It moves to the first note, where the decisions are listed.
	 */
	useEffect( () => {
		if ( isShown || ! hadFocusRef.current ) {
			return;
		}
		hadFocusRef.current = false;
		const list = sidebarRef.current;
		const target =
			list?.querySelector< HTMLElement >( '[role="treeitem"]' ) ??
			// The filters can hide every note.
			list
				?.closest( '.interface-complementary-area' )
				?.querySelector< HTMLElement >( 'input, button' );
		target?.focus();
	}, [ isShown, sidebarRef ] );
	if ( ! isSuggestionModeEnabled() || ! isShown ) {
		return null;
	}

	const run = async ( decision: SuggestionDecision ) => {
		const noticeId = 'editor-suggestions-decided';
		setAsking( null );
		setBusy( decision );
		removeNotice( noticeId );
		try {
			const { decided, skipped } = await decideAll( decision, pending );
			const message =
				decision === 'applied'
					? sprintf(
							/* translators: %d: Number of suggestions. */
							_n(
								'%d suggestion accepted.',
								'%d suggestions accepted.',
								decided
							),
							decided
						)
					: sprintf(
							/* translators: %d: Number of suggestions. */
							_n(
								'%d suggestion rejected.',
								'%d suggestions rejected.',
								decided
							),
							decided
						);
			if ( ! skipped.length ) {
				createNotice( 'success', message, {
					id: noticeId,
					type: 'snackbar',
					isDismissible: true,
				} );
				return;
			}
			const blockEditor = registry.select( blockEditorStore );
			const named: string[] = skipped
				.slice( 0, MAX_NAMED )
				.map( ( { thread, reason } ) =>
					sprintf(
						/* translators: 1: A suggestion, e.g. "Jane Doe, Delete: “30 days”". 2: Why it is still open, a full sentence. */
						__( '%1$s (%2$s)' ),
						describeSuggestion( blockEditor, thread ),
						reason
					)
				);
			if ( skipped.length > MAX_NAMED ) {
				named.push(
					sprintf(
						/* translators: %d: Number of suggestions that are not named. */
						_n(
							'and %d more',
							'and %d more',
							skipped.length - MAX_NAMED
						),
						skipped.length - MAX_NAMED
					)
				);
			}
			createNotice(
				'warning',
				[
					message,
					sprintf(
						/* translators: 1: Number of suggestions. 2: The suggestions, separated by semicolons. */
						_n(
							'%1$d suggestion is still open: %2$s',
							'%1$d suggestions are still open: %2$s',
							skipped.length
						),
						skipped.length,
						named.join( '; ' )
					),
				].join( ' ' ),
				{ id: noticeId, isDismissible: true, speak: true }
			);
		} finally {
			setBusy( null );
		}
	};

	return (
		<BulkActionsBar
			onRemove={ ( hadFocus ) => {
				hadFocusRef.current = hadFocus;
			} }
		>
			<WCButton
				size="compact"
				variant="secondary"
				isBusy={ busy === 'applied' }
				disabled={ !! busy }
				accessibleWhenDisabled
				onClick={ () => setAsking( 'applied' ) }
			>
				{ __( 'Accept all' ) }
			</WCButton>
			<WCButton
				size="compact"
				variant="secondary"
				isBusy={ busy === 'rejected' }
				disabled={ !! busy }
				accessibleWhenDisabled
				onClick={ () => setAsking( 'rejected' ) }
			>
				{ __( 'Reject all' ) }
			</WCButton>
			{ asking && (
				<ConfirmDialog
					isOpen
					onConfirm={ () => run( asking ) }
					onCancel={ () => setAsking( null ) }
					confirmButtonText={
						asking === 'applied'
							? __( 'Accept all' )
							: __( 'Reject all' )
					}
				>
					{ asking === 'applied'
						? sprintf(
								/* translators: %d: Number of suggestions. */
								_n(
									'Accept %d open suggestion? Save the post to keep the change.',
									'Accept all %d open suggestions? Save the post to keep the changes.',
									pending.length
								),
								pending.length
							)
						: sprintf(
								/* translators: %d: Number of suggestions. */
								_n(
									'Reject %d open suggestion? Save the post to keep the change.',
									'Reject all %d open suggestions? Save the post to keep the changes.',
									pending.length
								),
								pending.length
							) }
				</ConfirmDialog>
			) }
		</BulkActionsBar>
	);
}
