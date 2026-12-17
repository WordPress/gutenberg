import clsx from 'clsx';
import { useMergeRefs, useViewportMatch } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import { __, _x, isRTL } from '@wordpress/i18n';
import { NavigableToolbar } from '@wordpress/block-editor';
import { ToolbarButton, ToolbarItem } from '@wordpress/components';
import { drawerLeft, drawerRight, listView, plus } from '@wordpress/icons';
import { useCallback, useEffect, useRef } from '@wordpress/element';
import type { MouseEvent } from 'react';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as preferencesStore } from '@wordpress/preferences';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';
import EditorHistoryRedo from '../editor-history/redo';
import EditorHistoryUndo from '../editor-history/undo';

function DocumentTools( {
	className,
	disableBlockTools = false,
	// The inserter and the List View are the two sections of one panel at
	// the start of the canvas, Insert and Structure. One button shows and
	// hides that panel, at the panel's edge, before undo and redo.
	hasLeftPanel = false,
}: {
	className?: string;
	disableBlockTools?: boolean;
	hasLeftPanel?: boolean;
} ) {
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );
	const {
		isDistractionFree,
		isInserterOpened,
		isListViewOpen,
		listViewShortcut,
		inserterSidebarToggleRef,
		listViewToggleRef,
		showIconLabels,
	} = useSelect( ( select ) => {
		const { get } = select( preferencesStore );
		const {
			isListViewOpened,
			getEditorMode,
			getInserterSidebarToggleRef,
			getListViewToggleRef,
		} = unlock( select( editorStore ) );
		const { getShortcutRepresentation } = select( keyboardShortcutsStore );

		return {
			isInserterOpened: select( editorStore ).isInserterOpened(),
			isListViewOpen: isListViewOpened(),
			listViewShortcut: getShortcutRepresentation(
				'core/editor/toggle-list-view'
			),
			inserterSidebarToggleRef: getInserterSidebarToggleRef(),
			listViewToggleRef: getListViewToggleRef(),
			showIconLabels: get( 'core', 'showIconLabels' ),
			isDistractionFree: get( 'core', 'distractionFree' ),
			isVisualMode: getEditorMode() === 'visual',
		};
	}, [] );

	const preventDefault = ( event: MouseEvent ) => {
		// Because the inserter behaves like a dialog,
		// if the inserter is opened already then when we click on the toggle button
		// then the initial click event will close the inserter and then be propagated
		// to the inserter toggle and it will open it again.
		// To prevent this we need to stop the propagation of the event.
		// This won't be necessary when the inserter no longer behaves like a dialog.

		if ( isInserterOpened ) {
			event.preventDefault();
		}
	};

	const isWideViewport = useViewportMatch( 'wide' );
	// Undo and redo aren't rendered below this, so they stay out of the roving tabindex.
	const isMediumViewport = useViewportMatch( 'medium' );

	/* translators: accessibility text for the editor toolbar */
	const toolbarAriaLabel = __( 'Document tools' );

	const toggleListView = useCallback(
		() => setIsListViewOpened( ! isListViewOpen ),
		[ setIsListViewOpened, isListViewOpen ]
	);

	const toggleInserter = useCallback(
		() => setIsInserterOpened( ! isInserterOpened ),
		[ isInserterOpened, setIsInserterOpened ]
	);

	// The panel opens on the section it last showed, and on Insert at first.
	const isLeftPanelOpen = isInserterOpened || isListViewOpen;
	const lastLeftPanelSectionRef = useRef( 'insert' );
	useEffect( () => {
		if ( isInserterOpened ) {
			lastLeftPanelSectionRef.current = 'insert';
		} else if ( isListViewOpen ) {
			lastLeftPanelSectionRef.current = 'structure';
		}
	}, [ isInserterOpened, isListViewOpen ] );
	const toggleLeftPanel = () => {
		if ( isLeftPanelOpen ) {
			setIsInserterOpened( false );
			setIsListViewOpened( false );
		} else if ( lastLeftPanelSectionRef.current === 'structure' ) {
			setIsListViewOpened( true );
		} else {
			setIsInserterOpened( true );
		}
	};
	// Whichever section closes hands focus back to this one button.
	const leftPanelToggleRef = useMergeRefs( [
		listViewToggleRef,
		inserterSidebarToggleRef,
	] );

	/* translators: button label text should, if possible, be under 16 characters. */
	const longLabel = _x(
		'Block Inserter',
		'Generic label for block inserter button'
	);
	const shortLabel = ! isInserterOpened ? __( 'Add' ) : __( 'Close' );

	const inserterToggle = ! isDistractionFree && (
		<ToolbarButton
			ref={ inserterSidebarToggleRef }
			className="editor-document-tools__inserter-toggle"
			variant="primary"
			isPressed={ isInserterOpened }
			onMouseDown={ preventDefault }
			onClick={ toggleInserter }
			disabled={ disableBlockTools }
			icon={ plus }
			label={ showIconLabels ? shortLabel : longLabel }
			showTooltip={ ! showIconLabels }
			aria-expanded={ isInserterOpened }
		/>
	);

	return (
		// Some plugins expect and use the `edit-post-header-toolbar` CSS class to
		// find the toolbar and inject UI elements into it. This is not officially
		// supported, but we're keeping it in the list of class names for backwards
		// compatibility.
		<NavigableToolbar
			className={ clsx(
				'editor-document-tools',
				'edit-post-header-toolbar',
				className
			) }
			aria-label={ toolbarAriaLabel }
			variant="unstyled"
		>
			<div className="editor-document-tools__left">
				{ ! hasLeftPanel && inserterToggle }
				{ ! isDistractionFree && hasLeftPanel && (
					<ToolbarButton
						ref={ leftPanelToggleRef }
						className="editor-document-tools__left-panel-toggle"
						isPressed={ isLeftPanelOpen }
						onClick={ toggleLeftPanel }
						disabled={ disableBlockTools }
						icon={ isRTL() ? drawerRight : drawerLeft }
						/* translators: Label of the button that shows and hides the panel for inserting blocks and seeing the document's structure. Should, if possible, be under 16 characters. */
						label={ __( 'Insert and structure' ) }
						showTooltip={ ! showIconLabels }
						variant={ showIconLabels ? 'tertiary' : undefined }
						aria-expanded={ isLeftPanelOpen }
					/>
				) }
				{ ( isWideViewport || ! showIconLabels ) && (
					<>
						{ isMediumViewport && (
							<>
								<ToolbarItem
									as={ EditorHistoryUndo }
									// @ts-expect-error ToolbarItem forwards props to the `as` component.
									showTooltip={ ! showIconLabels }
									variant={
										showIconLabels ? 'tertiary' : undefined
									}
									size="compact"
								/>
								<ToolbarItem
									as={ EditorHistoryRedo }
									// @ts-expect-error ToolbarItem forwards props to the `as` component.
									showTooltip={ ! showIconLabels }
									variant={
										showIconLabels ? 'tertiary' : undefined
									}
									size="compact"
								/>
							</>
						) }
						{ ! isDistractionFree && ! hasLeftPanel && (
							<ToolbarButton
								className="editor-document-tools__document-overview-toggle"
								icon={ listView }
								disabled={ disableBlockTools }
								isPressed={ isListViewOpen }
								/* translators: button label text should, if possible, be under 16 characters. */
								label={ __( 'Document Overview' ) }
								onClick={ toggleListView }
								shortcut={ listViewShortcut ?? undefined }
								showTooltip={ ! showIconLabels }
								variant={
									showIconLabels ? 'tertiary' : undefined
								}
								aria-expanded={ isListViewOpen }
								ref={ listViewToggleRef }
							/>
						) }
					</>
				) }
			</div>
		</NavigableToolbar>
	);
}

export default DocumentTools;
