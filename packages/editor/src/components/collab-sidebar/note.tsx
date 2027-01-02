import clsx from 'clsx';
import { useRef, useState, useLayoutEffect } from '@wordpress/element';
import type { ComponentPropsWithoutRef, ReactNode, RefObject } from 'react';
import {
	__experimentalConfirmDialog as ConfirmDialog,
	Button as WCButton,
} from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Button.
	Button as UIButton,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { __, _x, sprintf } from '@wordpress/i18n';
import { moreVertical, published } from '@wordpress/icons';
import { NoteCard } from './note-card';
import { NoteForm } from './note-form';
import SuggestionActions, {
	SuggestionActionButtons,
	useIsSuggestionSettled,
	useSuggestionDecision,
} from './suggestion-actions';
import { NoteReactions } from './reactions/note-reactions';
import { isSuggestionModeEnabled } from '../suggestion-mode/gate';
import { getSuggestionNote } from '../suggestion-mode/suggestion-store';
import type { ThreadRecord } from './hooks';
import type { OnEditNote } from './types';

interface NoteMenuItem {
	id: string;
	title: string;
	isEligible: ( note: ThreadRecord ) => boolean;
	onClick: () => void;
}

function NoteActionsMenu( {
	items,
	buttonRef,
}: {
	items: NoteMenuItem[];
	buttonRef: RefObject< HTMLButtonElement | null >;
} ) {
	return (
		<Menu.Root
			// Let outside interactions reach the note thread's focus-out
			// handling so it can clear the selection.
			modal={ false }
		>
			<Menu.Trigger
				disabled={ ! items.length }
				render={
					<WCButton
						ref={ buttonRef }
						size="small"
						icon={ moreVertical }
						label={ __( 'Actions' ) }
						accessibleWhenDisabled
					/>
				}
			/>
			<Menu.Popup
				positioner={ <Menu.Positioner side="bottom" align="end" /> }
			>
				{ items.map( ( item ) => (
					<Menu.Item key={ item.id } onClick={ item.onClick }>
						<Menu.ItemLabel>{ item.title }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
}

export function Note( {
	contentId,
	toggleProps,
	afterToggle,
	note,
	parentNote,
	isSelected,
	onEditNote,
	onDeleteNote,
	onResolve,
	isThreadResolved = false,
}: {
	contentId?: string;
	toggleProps?: ComponentPropsWithoutRef< 'button' >;
	afterToggle?: ReactNode;
	note: ThreadRecord;
	parentNote?: ThreadRecord;
	isSelected: boolean;
	onEditNote: OnEditNote;
	onDeleteNote: ( note: ThreadRecord ) => Promise< void >;
	onResolve?: () => void;
	isThreadResolved?: boolean;
} ) {
	const [ actionState, setActionState ] = useState<
		'edit' | 'delete' | null
	>( null );
	const actionButtonRef = useRef< HTMLButtonElement >( null );

	const commentRef = useRef< HTMLDivElement >( null );
	const rawContent = note?.content?.raw;
	const [ prevContent, setPrevContent ] = useState( rawContent );
	const [ isExpanded, setIsExpanded ] = useState( false );
	const [ isOverflowing, setIsOverflowing ] = useState( false );

	// Collapse whenever the content changes so it can be re-measured.
	if ( prevContent !== rawContent ) {
		setPrevContent( rawContent );
		setIsExpanded( false );
	}

	// Measure the (clamped) content to decide whether the toggle is needed.
	useLayoutEffect( () => {
		const commentElement = commentRef.current;
		if ( commentElement ) {
			setIsOverflowing(
				commentElement.scrollHeight > commentElement.clientHeight
			);
		}
	}, [ rawContent ] );

	// Suggestion threads expose their own Accept/Reject affordance in the
	// header; the generic "Resolve" button would duplicate that action with
	// a confusingly similar checkmark icon, so hide it for suggestion notes.
	const hasSuggestionPayload = !! getSuggestionNote( note )?.isSuggestion;
	const suggestionDecision = useSuggestionDecision(
		hasSuggestionPayload ? note : null
	);
	const isSuggestionSettled = useIsSuggestionSettled( note );
	const canResolve = note.parent === 0 && ! hasSuggestionPayload;
	const isReviewableSuggestion =
		note.parent === 0 && hasSuggestionPayload && isSuggestionModeEnabled();
	const metaStatus = note.meta?._wp_note_status;
	const isResolutionNote =
		metaStatus === 'resolved' || metaStatus === 'reopen';
	const hasUserText =
		typeof rawContent === 'string' && rawContent.trim() !== '';

	const hasResolved = ( status: string ) =>
		status === 'approved' || parentNote?.status === 'approved';

	const menuItems: NoteMenuItem[] = [
		{
			id: 'edit',
			title: __( 'Edit' ),
			// A suggestion's card says what it proposes; text added to its
			// note would outlive the decision. Replies carry the discussion.
			isEligible: ( { status } ) =>
				! isReviewableSuggestion &&
				( ! isResolutionNote || hasUserText ) &&
				! hasResolved( status ),
			onClick: () => setActionState( 'edit' ),
		},
		{
			id: 'reopen',
			title: _x( 'Reopen', 'Reopen note' ),
			// A decided suggestion can be reopened too, unless its decision
			// is saved and nothing is left in the post to accept. Only with
			// the experiment on, like every other decision on a suggestion.
			isEligible: ( { status } ) =>
				( canResolve ||
					( isReviewableSuggestion && ! isSuggestionSettled ) ) &&
				hasResolved( status ),
			onClick: () => onEditNote( note, { status: 'hold' } ),
		},
		{
			id: 'delete',
			title: __( 'Delete' ),
			// A suggestion is closed with Accept or Reject, which take its
			// marker out of the content: deleting the note would strand it.
			isEligible: ( { status } ) =>
				! isReviewableSuggestion &&
				( canResolve ||
					( ! isResolutionNote && ! hasResolved( status ) ) ),
			onClick: () => setActionState( 'delete' ),
		},
	];
	const availableItems = menuItems.filter( ( item ) =>
		item.isEligible( note )
	);

	const deleteConfirmMessage =
		note.parent === 0
			? __(
					"Are you sure you want to delete this note? This will also delete all of this note's replies."
				)
			: __( 'Are you sure you want to delete this reply?' );

	const handleCancel = () => {
		setActionState( null );
		actionButtonRef.current?.focus();
	};

	let body: ReactNode;
	if ( actionState === 'edit' ) {
		body = (
			<>
				{ /* Still describes the thread's toggle while the form is open. */ }
				{ contentId && (
					<div
						id={ contentId }
						hidden
						dangerouslySetInnerHTML={ {
							__html: note?.content?.rendered ?? '',
						} }
					/>
				) }
				<NoteForm
					onSubmit={ async ( value ) => {
						const saved = await onEditNote( note, {
							content: value,
						} );
						// Keep the form open on failure so the edit isn't lost.
						if ( saved ) {
							handleCancel();
						}
						return saved;
					} }
					onCancel={ handleCancel }
					note={ note }
					labels={ {
						submit: _x( 'Update', 'verb' ),
						input:
							note.parent === 0
								? sprintf(
										// translators: %s: author name.
										__( 'Edit note by %s' ),
										note.author_name
									)
								: sprintf(
										// translators: %s: author name.
										__( 'Edit reply by %s' ),
										note.author_name
									),
					} }
				/>
			</>
		);
	} else {
		let content: string | undefined;
		if ( isResolutionNote ) {
			const actionText =
				metaStatus === 'resolved'
					? __( 'Marked as resolved' )
					: __( 'Reopened' );
			const raw = note?.content?.raw;
			content =
				raw && typeof raw === 'string' && raw.trim() !== ''
					? sprintf(
							// translators: %1$s: action label ("Marked as resolved" or "Reopened"); %2$s: note text.
							__( '%1$s: %2$s' ),
							actionText,
							raw
						)
					: actionText;
		} else {
			content = note?.content?.rendered;
		}

		body = (
			<div
				ref={ commentRef }
				id={ contentId }
				className={ clsx( 'editor-collab-sidebar-panel__note-content', {
					'editor-collab-sidebar-panel__resolution-text':
						isResolutionNote,
					'is-collapsed': ! isExpanded,
				} ) }
				dangerouslySetInnerHTML={ { __html: content ?? '' } }
			/>
		);
	}

	const showActions = isSelected || hasSuggestionPayload;
	const actions = showActions ? (
		<>
			{ hasSuggestionPayload && (
				<SuggestionActionButtons decision={ suggestionDecision } />
			) }
			{ isSelected && canResolve && onResolve && (
				<WCButton
					label={ _x( 'Resolve', 'Mark note as resolved' ) }
					size="small"
					icon={ published }
					disabled={ note.status === 'approved' }
					accessibleWhenDisabled={ note.status === 'approved' }
					onClick={ onResolve }
				/>
			) }
			{ /* A pending or settled suggestion has no menu actions. */ }
			{ isSelected &&
				( ! isReviewableSuggestion || availableItems.length > 0 ) && (
					<NoteActionsMenu
						items={ availableItems }
						buttonRef={ actionButtonRef }
					/>
				) }
		</>
	) : null;

	return (
		<NoteCard
			note={ note }
			actions={ actions }
			toggleProps={ toggleProps }
			afterToggle={ afterToggle }
			className="editor-collab-sidebar-panel__note"
		>
			<div className="editor-collab-sidebar-panel__note-body">
				{ body }
				<NoteReactions
					noteId={ note.id }
					// Not while editing: the trigger floats over the form's
					// text field.
					canReact={
						isSelected &&
						actionState !== 'edit' &&
						! isThreadResolved
					}
					disabled={ isThreadResolved }
				/>
			</div>
			{ hasSuggestionPayload && (
				<SuggestionActions
					thread={ note }
					decision={ suggestionDecision }
					onReopen={ () => onEditNote( note, { status: 'hold' } ) }
				/>
			) }
			{ actionState === 'delete' && (
				<ConfirmDialog
					isOpen
					onConfirm={ () => {
						onDeleteNote( note );
						setActionState( null );
					} }
					onCancel={ handleCancel }
					confirmButtonText={ __( 'Delete' ) }
				>
					{ deleteConfirmMessage }
				</ConfirmDialog>
			) }
			{ isOverflowing && 'edit' !== actionState && (
				<UIButton
					className="editor-collab-sidebar-panel__show-more-button"
					variant="unstyled"
					size="small"
					onClick={ () => setIsExpanded( ! isExpanded ) }
				>
					{ ! isExpanded ? __( 'Show more' ) : __( 'Show less' ) }
				</UIButton>
			) }
		</NoteCard>
	);
}
