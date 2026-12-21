import clsx from 'clsx';
import {
	useCallback,
	useRef,
	useState,
	useLayoutEffect,
} from '@wordpress/element';
import type { ReactNode, RefObject } from 'react';
import { useInstanceId, useResizeObserver } from '@wordpress/compose';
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
import { truncateToFit } from './truncate-content';
import { NoteForm } from './note-form';
import { NoteReactions } from './reactions/note-reactions';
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
	note,
	parentNote,
	isSelected,
	onEditNote,
	onDeleteNote,
	onResolve,
	isThreadResolved = false,
}: {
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

	const [ contentElement, setContentElement ] =
		useState< HTMLDivElement | null >( null );
	// The same element, for the imperative reads and writes below.
	const contentRef = useRef< HTMLDivElement | null >( null );
	const rawContent = note?.content?.raw;
	const [ prevContent, setPrevContent ] = useState( rawContent );
	const [ isExpanded, setIsExpanded ] = useState( false );
	/*
	 * `null` while the content still has to be measured, `false` once it is
	 * known to fit, and the truncated markup once it is known not to.
	 */
	const [ collapsedContent, setCollapsedContent ] = useState<
		string | false | null
	>( null );
	const isOverflowing = typeof collapsedContent === 'string';
	const contentId = useInstanceId(
		Note,
		'editor-collab-sidebar-note-content'
	);

	// Collapse whenever the content changes so it can be re-measured.
	if ( prevContent !== rawContent ) {
		setPrevContent( rawContent );
		setIsExpanded( false );
		setCollapsedContent( null );
	}

	/*
	 * Cut the collapsed note down to the text that actually fits. Truncating
	 * rather than clipping keeps hidden text out of the tab order and out of
	 * the accessibility tree, so "Show more" hides what it says it hides.
	 */
	useLayoutEffect( () => {
		if ( collapsedContent !== null || isExpanded || ! contentElement ) {
			return;
		}
		// The element holds the full content on the render that lands here.
		setCollapsedContent( truncateToFit( contentElement ) ?? false );
	}, [ collapsedContent, isExpanded, contentElement ] );

	/*
	 * The cut depends on how the text wraps, so a narrower or wider sidebar
	 * has to be measured again. Height changes are ignored, since truncating
	 * changes the height itself.
	 */
	const measuredWidthRef = useRef< number | null >( null );
	const observeWidth = useResizeObserver( ( entries ) => {
		const width = entries[ 0 ]?.contentRect.width;
		if (
			measuredWidthRef.current !== null &&
			width !== measuredWidthRef.current
		) {
			setCollapsedContent( null );
		}
		measuredWidthRef.current = width;
	} );
	const setContentRef = useCallback(
		( node: HTMLDivElement | null ) => {
			contentRef.current = node;
			setContentElement( node );
			observeWidth( node );
		},
		[ observeWidth ]
	);

	/*
	 * The toggle sits below the text it reveals, so expanding from the button
	 * would leave a screen reader reading backwards to reach the start of the
	 * note. Move the reading position to the content instead.
	 */
	const shouldFocusContentRef = useRef( false );
	useLayoutEffect( () => {
		if ( isExpanded && shouldFocusContentRef.current ) {
			shouldFocusContentRef.current = false;
			contentElement?.focus();
		}
	}, [ isExpanded, contentElement ] );

	/*
	 * Whatever the truncation left behind is still clamped, and text can
	 * reflow past the clamp afterwards, when a web font swaps in for example.
	 * Reset the offset a browser may have scrolled to reach that text, so a
	 * re-collapsed note opens on its first lines rather than a middle slice.
	 */
	useLayoutEffect( () => {
		if ( ! isExpanded && contentRef.current ) {
			contentRef.current.scrollTop = 0;
		}
	}, [ isExpanded, collapsedContent, contentElement ] );

	const canResolve = note.parent === 0;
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
			isEligible: ( { status } ) =>
				( ! isResolutionNote || hasUserText ) &&
				! hasResolved( status ),
			onClick: () => setActionState( 'edit' ),
		},
		{
			id: 'reopen',
			title: _x( 'Reopen', 'Reopen note' ),
			isEligible: ( { status } ) => canResolve && hasResolved( status ),
			onClick: () => onEditNote( note, { status: 'hold' } ),
		},
		{
			id: 'delete',
			title: __( 'Delete' ),
			isEligible: ( { status } ) =>
				canResolve || ( ! isResolutionNote && ! hasResolved( status ) ),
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

		const collapsed = ! isExpanded && isOverflowing;
		body = (
			<div
				ref={ setContentRef }
				id={ contentId }
				// Not a tab stop; a target for the toggle to move focus to.
				tabIndex={ -1 }
				className={ clsx( 'editor-collab-sidebar-panel__note-content', {
					'editor-collab-sidebar-panel__resolution-text':
						isResolutionNote,
					'is-collapsed': ! isExpanded,
				} ) }
				/*
				 * Truncation is measured once, so text can still reflow past
				 * the clamp afterwards. Expand if focus reaches something left
				 * below it, rather than leaving focus out of sight.
				 */
				onFocusCapture={ ( event ) => {
					if (
						contentElement &&
						event.target !== contentElement &&
						event.target.getBoundingClientRect().bottom >
							contentElement.getBoundingClientRect().bottom
					) {
						setIsExpanded( true );
					}
				} }
				dangerouslySetInnerHTML={ {
					__html: ( collapsed ? collapsedContent : content ) || '',
				} }
			/>
		);
	}

	const actions = isSelected ? (
		<>
			{ canResolve && onResolve && (
				<WCButton
					label={ _x( 'Resolve', 'Mark note as resolved' ) }
					size="small"
					icon={ published }
					disabled={ note.status === 'approved' }
					accessibleWhenDisabled={ note.status === 'approved' }
					onClick={ onResolve }
				/>
			) }
			<NoteActionsMenu
				items={ availableItems }
				buttonRef={ actionButtonRef }
			/>
		</>
	) : null;

	return (
		<NoteCard
			note={ note }
			actions={ actions }
			className="editor-collab-sidebar-panel__note"
			role={ note.parent !== 0 ? 'treeitem' : undefined }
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
					aria-expanded={ isExpanded }
					aria-controls={ contentId }
					onClick={ () => {
						shouldFocusContentRef.current = ! isExpanded;
						setIsExpanded( ! isExpanded );
					} }
				>
					{ ! isExpanded ? __( 'Show more' ) : __( 'Show less' ) }
				</UIButton>
			) }
		</NoteCard>
	);
}
