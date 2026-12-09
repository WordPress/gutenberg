import clsx from 'clsx';
import {
	InterfaceSkeleton,
	ComplementaryArea,
	store as interfaceStore,
} from '@wordpress/interface';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	BlockBreadcrumb,
	BlockToolbar,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useViewportMatch } from '@wordpress/compose';
import {
	useState,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
} from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { InlineNotices } from '@wordpress/notices';
import { ThemeProvider } from '@wordpress/theme';
import { Stack } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import TemplateValidationNotice from '../template-validation-notice';
import Header from '../header';
import InserterSidebar from '../inserter-sidebar';
import ListViewSidebar from '../list-view-sidebar';
import { sidebars } from '../sidebar/constants';
import { CanvasFooter, CanvasToolbar, LeftColumn } from './three-columns';
import ResizeHandle from './resize-handle';
import {
	RevisionsHeader,
	RevisionsCanvas,
	RevisionsCodeDiff,
} from '../post-revisions-preview';
import { CollaboratorsOverlay } from '../collaborators-overlay';
import { useCollaboratorNotifications } from '../collaborators-presence/use-collaborator-notifications';
import SavePublishPanels from '../save-publish-panels';
import TextEditor from '../text-editor';
import VisualEditor from '../visual-editor';
import StylesCanvas from '../styles-canvas';
import ViewportStatus from '../viewport-status';

const { blockToolbarShowPlaceholderKey } = unlock( blockEditorPrivateApis );

// The columns' widths, as the surface-width-sm, -md and -lg tokens.
const COLUMN_WIDTH = { min: 320, default: 400, max: 560 };

// The settings have no rail, so they can be narrower and needn't be as wide:
// the left column's limits, less its 64px rail.
const RIGHT_COLUMN_WIDTH = { min: 256, default: 400, max: 496 };

const interfaceLabels = {
	/* translators: accessibility text for the editor top bar landmark region. */
	header: __( 'Editor top bar' ),
	/* translators: accessibility text for the editor content landmark region. */
	body: __( 'Editor content' ),
	/* translators: accessibility text for the editor settings landmark region. */
	sidebar: __( 'Editor settings' ),
	/* translators: accessibility text for the editor publish landmark region. */
	actions: __( 'Editor publish' ),
	/* translators: accessibility text for the editor footer landmark region. */
	footer: __( 'Editor footer' ),
};

function Notices() {
	const isValidTemplate = useSelect( ( select ) => {
		return select( blockEditorStore ).isValidTemplate();
	}, [] );

	return (
		<ThemeProvider cornerRadius="none">
			<InlineNotices
				className="editor-notices"
				pinnedNoticesClassName="editor-notices__pinned"
				dismissibleNoticesClassName="editor-notices__dismissible"
			>
				{ ! isValidTemplate && <TemplateValidationNotice /> }
			</InlineNotices>
		</ThemeProvider>
	);
}

export default function EditorInterface( {
	className,
	children,
	forceIsDirty,
	contentRef,
	autoFocus,
	customSaveButton,
	customSavePanel,
	forceDisableBlockTools,
	iframeProps,
	rail,
	onActionPerformed,
} ) {
	const {
		mode,
		postId,
		postType,
		isInserterOpened,
		isListViewOpened,
		isDistractionFree,
		isPreviewMode,
		showBlockBreadcrumbs,
		hasFixedToolbar,
		hasCanvasWidth,
		postTypeLabel,
		stylesPath,
		showStylebook,
		isRevisionsMode,
		currentRevisionId,
		showDiff,
	} = useSelect( ( select ) => {
		const { get } = select( preferencesStore );
		const {
			getEditorSettings,
			getPostTypeLabel,
			getCurrentPostType,
			getCurrentPostId,
		} = select( editorStore );
		const {
			getStylesPath,
			getShowStylebook,
			isRevisionsMode: _isRevisionsMode,
			isShowingRevisionDiff,
			getCanvasWidth,
		} = unlock( select( editorStore ) );
		const editorSettings = getEditorSettings();

		let _mode = select( editorStore ).getEditorMode();
		if ( ! editorSettings.richEditingEnabled && _mode === 'visual' ) {
			_mode = 'text';
		}
		if ( ! editorSettings.codeEditingEnabled && _mode === 'text' ) {
			_mode = 'visual';
		}

		return {
			mode: _mode,
			postId: getCurrentPostId(),
			postType: getCurrentPostType(),
			isInserterOpened: select( editorStore ).isInserterOpened(),
			isListViewOpened: select( editorStore ).isListViewOpened(),
			isDistractionFree: get( 'core', 'distractionFree' ),
			isPreviewMode: editorSettings.isPreviewMode,
			showBlockBreadcrumbs: get( 'core', 'showBlockBreadcrumbs' ),
			hasFixedToolbar: get( 'core', 'fixedToolbar' ),
			hasCanvasWidth: getCanvasWidth() !== undefined,
			postTypeLabel: getPostTypeLabel(),
			stylesPath: getStylesPath(),
			showStylebook: getShowStylebook(),
			isRevisionsMode: _isRevisionsMode(),
			currentRevisionId: unlock(
				select( editorStore )
			).getCurrentRevisionId(),
			showDiff: isShowingRevisionDiff(),
		};
	}, [] );
	const { setShowRevisionDiff, setCurrentRevisionId } = unlock(
		useDispatch( editorStore )
	);
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );
	const registry = useRegistry();

	/*
	 * A host can pass views of its own, the site's views. The editor then
	 * lays out in three columns: a left column that switches between the
	 * site's views and the document's layers (List View, Outline and the
	 * inserter), the canvas, and the settings on the right.
	 */
	const hasRail = !! rail && ! isPreviewMode && ! isDistractionFree;
	const openRailView = hasRail
		? rail.views.find( ( view ) => view.id === rail.openViewId )
		: undefined;
	const isWide = useViewportMatch( 'wide' );
	const [ listViewTab, setListViewTab ] = useState( 'list-view' );
	const isLayersOpen =
		hasRail &&
		mode === 'visual' &&
		( isInserterOpened || isListViewOpened );
	let leftTab = null;
	if ( isLayersOpen ) {
		leftTab = 'layers';
	} else if ( openRailView ) {
		leftTab = 'site';
	}
	const layersViewId = isInserterOpened ? 'insert' : listViewTab;

	const railRef = useRef( rail );
	// What the left column reopens: the last tab and views open.
	const lastRailViewIdRef = useRef( null );
	const lastLeftTabRef = useRef( 'site' );
	// The Document tab opens on the document's settings until another of its
	// views is picked.
	const lastLayersViewIdRef = useRef( 'settings' );
	// Declared before the effects that read it, so they see this render's.
	useLayoutEffect( () => {
		railRef.current = rail;
		if ( openRailView ) {
			lastRailViewIdRef.current = openRailView.id;
		}
		if ( leftTab ) {
			lastLeftTabRef.current = leftTab;
		}
		if ( isLayersOpen ) {
			lastLayersViewIdRef.current = layersViewId;
		}
	} );

	const { isRightOpen, hasBlockSelection } = useSelect(
		( select ) => ( {
			isRightOpen:
				!! select( interfaceStore ).getActiveComplementaryArea(
					'core'
				),
			hasBlockSelection:
				!! select( blockEditorStore ).getBlockSelectionStart(),
		} ),
		[]
	);
	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );

	const openLayersView = ( id ) => {
		if ( id === 'insert' ) {
			setIsInserterOpened( true );
			return;
		}
		setListViewTab( id );
		setIsListViewOpened( true );
	};
	const openSiteView = ( id ) => {
		setIsInserterOpened( false );
		setIsListViewOpened( false );
		railRef.current.onChangeView( id );
	};
	const changeLeftTab = ( tab ) => {
		if ( tab === 'layers' ) {
			railRef.current.onChangeView( null );
			openLayersView( lastLayersViewIdRef.current );
			return;
		}
		const { views } = railRef.current;
		const lastId = lastRailViewIdRef.current;
		openSiteView(
			views.some( ( view ) => view.id === lastId )
				? lastId
				: ( views[ 0 ]?.id ?? null )
		);
	};
	/*
	 * With three columns, a revision is previewed in the canvas and picked
	 * from the Document tab's Revisions view. Entering revisions mode from
	 * elsewhere opens that view; opening another view leaves it, and so
	 * does picking "Current version". Closing the column keeps the preview,
	 * which is how a small screen reveals it.
	 */
	const previousRevisionsModeRef = useRef( isRevisionsMode );
	useEffect( () => {
		const wasRevisionsMode = previousRevisionsModeRef.current;
		previousRevisionsModeRef.current = isRevisionsMode;
		if ( hasRail && isWide && isRevisionsMode && ! wasRevisionsMode ) {
			railRef.current.onChangeView( null );
			setListViewTab( 'revisions' );
			setIsListViewOpened( true );
		}
	}, [ hasRail, isWide, isRevisionsMode, setIsListViewOpened ] );

	const previousLeftViewRef = useRef( { leftTab, layersViewId } );
	useEffect( () => {
		const previous = previousLeftViewRef.current;
		previousLeftViewRef.current = { leftTab, layersViewId };
		if ( ! hasRail || ! isRevisionsMode || ! leftTab ) {
			return;
		}
		const hasChanged =
			previous.leftTab !== leftTab ||
			previous.layersViewId !== layersViewId;
		const isOnRevisions =
			leftTab === 'layers' && layersViewId === 'revisions';
		if ( hasChanged && ! isOnRevisions ) {
			setCurrentRevisionId( null );
		}
	}, [
		hasRail,
		isRevisionsMode,
		leftTab,
		layersViewId,
		setCurrentRevisionId,
	] );

	const closeLeft = () => {
		setIsInserterOpened( false );
		setIsListViewOpened( false );
		railRef.current?.onChangeView( null );
	};
	const toggleLeft = () => {
		if ( leftTab ) {
			closeLeft();
		} else {
			changeLeftTab( lastLeftTabRef.current );
		}
	};
	const toggleRight = () => {
		if ( isRightOpen ) {
			disableComplementaryArea( 'core' );
		} else if ( hasRail ) {
			// The right column is the block's settings alone.
			enableComplementaryArea( 'core', sidebars.block );
		} else {
			enableComplementaryArea(
				'core',
				hasBlockSelection ? sidebars.block : sidebars.document
			);
		}
	};
	/*
	 * The side columns' widths, which their handles change. While dragging,
	 * the handles set the widths' CSS variables straight on the layout, so
	 * the editor doesn't render on every move; the widths are kept when the
	 * drag ends.
	 */
	const [ columnWidths, setColumnWidths ] = useState(
		() =>
			registry
				.select( preferencesStore )
				.get( 'core', 'siteEditorColumnWidths' ) ?? {}
	);
	const leftWidth = columnWidths.left ?? COLUMN_WIDTH.default;
	// A width saved under earlier limits is kept within the current ones.
	const rightWidth = Math.min(
		Math.max(
			columnWidths.right ?? RIGHT_COLUMN_WIDTH.default,
			RIGHT_COLUMN_WIDTH.min
		),
		RIGHT_COLUMN_WIDTH.max
	);
	const skeletonRef = useRef( null );
	const setColumnWidthVariable = ( side, width ) =>
		skeletonRef.current?.style.setProperty(
			`--editor-${ side }-column-width`,
			`${ width }px`
		);
	useLayoutEffect( () => {
		setColumnWidthVariable( 'left', leftWidth );
		setColumnWidthVariable( 'right', rightWidth );
	} );
	const saveColumnWidth = ( side, width ) => {
		const next = { ...columnWidths, [ side ]: width };
		setColumnWidths( next );
		registry
			.dispatch( preferencesStore )
			.set( 'core', 'siteEditorColumnWidths', next );
	};

	/*
	 * The document's settings are a view of the left column, so asking for
	 * them in the right column, such as from a command or a button, opens
	 * that view instead, and the right column keeps to the block. When the
	 * editor loads with them saved as open, it only swaps them for the block.
	 */
	const isDocumentSidebarActive = useSelect(
		( select ) =>
			select( interfaceStore ).getActiveComplementaryArea( 'core' ) ===
			sidebars.document,
		[]
	);
	const hasCheckedDocumentSidebarRef = useRef( false );
	useEffect( () => {
		if ( ! hasRail ) {
			return;
		}
		const isFirstCheck = ! hasCheckedDocumentSidebarRef.current;
		hasCheckedDocumentSidebarRef.current = true;
		if ( ! isDocumentSidebarActive ) {
			return;
		}
		enableComplementaryArea( 'core', sidebars.block );
		if ( ! isFirstCheck ) {
			railRef.current?.onChangeView( null );
			setIsInserterOpened( false );
			setListViewTab( 'settings' );
			setIsListViewOpened( true );
		}
	}, [
		hasRail,
		isDocumentSidebarActive,
		enableComplementaryArea,
		setIsInserterOpened,
		setIsListViewOpened,
	] );

	const closeOverlays = () => {
		closeLeft();
		disableComplementaryArea( 'core' );
	};

	// On a small screen the left column covers the canvas, so picking a
	// revision closes it to show the preview.
	const previousRevisionIdRef = useRef( currentRevisionId );
	useEffect( () => {
		const previous = previousRevisionIdRef.current;
		previousRevisionIdRef.current = currentRevisionId;
		if (
			hasRail &&
			! isWide &&
			currentRevisionId &&
			currentRevisionId !== previous
		) {
			setIsInserterOpened( false );
			setIsListViewOpened( false );
			railRef.current?.onChangeView( null );
		}
	}, [
		hasRail,
		isWide,
		currentRevisionId,
		setIsInserterOpened,
		setIsListViewOpened,
	] );

	// Opening the inserter or List View, from anywhere, such as a block's
	// inserter or a shortcut, closes the site's views.
	useEffect( () => {
		if (
			( isInserterOpened || isListViewOpened ) &&
			railRef.current?.openViewId
		) {
			railRef.current.onChangeView( null );
		}
	}, [ isInserterOpened, isListViewOpened ] );

	// Apply the `showListViewByDefault` preference whenever the editor enters
	// edit mode: on mount for editors that are always editable (the post
	// editor), and on the preview → edit transition for the site editors,
	// which keep this component mounted across it. The preferences are read at
	// transition time only, so toggling the list view or the preferences
	// mid-session is never overridden. Disabled for small viewports, and by
	// `distractionFree` mode, which has no room for the list view.
	useLayoutEffect( () => {
		const isMediumOrBigger =
			window.matchMedia( '(min-width: 782px)' ).matches;
		const { get } = registry.select( preferencesStore );
		setIsListViewOpened(
			! isPreviewMode &&
				isMediumOrBigger &&
				!! get( 'core', 'showListViewByDefault' ) &&
				! get( 'core', 'distractionFree' ) &&
				// A view the host left open stays open.
				! railRef.current?.openViewId
		);
	}, [ isPreviewMode, registry, setIsListViewOpened ] );

	// On wide screens, open the left column as it was left: on its Site or
	// Layers tab, or closed. Narrow screens close both side columns, which
	// then open over the canvas.
	useLayoutEffect( () => {
		if ( ! hasRail ) {
			return;
		}
		const saved = registry
			.select( preferencesStore )
			.get( 'core', 'siteEditorLeftColumn' );
		if ( ! isWide || saved === 'closed' ) {
			setIsInserterOpened( false );
			setIsListViewOpened( false );
			railRef.current.onChangeView( null );
			if ( ! isWide ) {
				disableComplementaryArea( 'core' );
			}
		} else if ( saved === 'layers' ) {
			railRef.current.onChangeView( null );
			setListViewTab( 'settings' );
			setIsListViewOpened( true );
		} else if ( ! railRef.current.openViewId ) {
			setIsListViewOpened( false );
			railRef.current.onChangeView( railRef.current.views[ 0 ]?.id );
		}
	}, [
		hasRail,
		isWide,
		registry,
		setIsInserterOpened,
		setIsListViewOpened,
		disableComplementaryArea,
	] );

	// Remember the left column's tab, or that it's closed, when it changes on
	// a wide screen. Narrow screens close it by themselves.
	const previousLeftTabRef = useRef( leftTab );
	useEffect( () => {
		const previous = previousLeftTabRef.current;
		previousLeftTabRef.current = leftTab;
		if ( ! hasRail || ! isWide || previous === leftTab ) {
			return;
		}
		registry
			.dispatch( preferencesStore )
			.set( 'core', 'siteEditorLeftColumn', leftTab ?? 'closed' );
	}, [ hasRail, isWide, leftTab, registry ] );

	// Runs unconditionally so join/leave/save notifications are dispatched
	// regardless of viewport width or whether the header centre area is visible.
	useCollaboratorNotifications( postId, postType );

	const isLargeViewport = useViewportMatch( 'medium' );
	let secondarySidebarLabel = __( 'Block Library' );
	if ( hasRail ) {
		secondarySidebarLabel =
			leftTab === 'layers' ? __( 'Document' ) : __( 'Site' );
	} else if ( isListViewOpened ) {
		secondarySidebarLabel = __( 'Document Overview' );
	}
	const shouldShowStylesCanvas =
		showStylebook || stylesPath?.startsWith( '/revisions' );
	const shouldShowBlockEditor = ! shouldShowStylesCanvas;

	// Local state for save panel.
	// Note 'truthy' callback implies an open panel.
	const [ entitiesSavedStatesCallback, setEntitiesSavedStatesCallback ] =
		useState( false );
	const closeEntitiesSavedStates = useCallback(
		( arg ) => {
			if ( typeof entitiesSavedStatesCallback === 'function' ) {
				entitiesSavedStatesCallback( arg );
			}
			setEntitiesSavedStatesCallback( false );
		},
		[ entitiesSavedStatesCallback ]
	);

	// When in revisions mode, render the revisions interface. The three
	// columns preview revisions in their own canvas instead.
	if ( isRevisionsMode && ! hasRail ) {
		return (
			<InterfaceSkeleton
				className={ clsx( 'editor-editor-interface', className ) }
				labels={ interfaceLabels }
				header={
					<RevisionsHeader
						showDiff={ showDiff }
						onToggleDiff={ () => setShowRevisionDiff( ! showDiff ) }
					/>
				}
				content={
					mode === 'text' ? (
						<RevisionsCodeDiff />
					) : (
						<RevisionsCanvas />
					)
				}
				sidebar={ <ComplementaryArea.Slot scope="core" /> }
			/>
		);
	}

	const canvas = (
		<>
			{ shouldShowStylesCanvas && <StylesCanvas /> }
			{ shouldShowBlockEditor && (
				<>
					{ ! isPreviewMode && mode === 'text' && (
						<TextEditor
							// We should auto-focus the canvas (title) on load.
							// eslint-disable-next-line jsx-a11y/no-autofocus
							autoFocus={ autoFocus }
						/>
					) }
					{ /*
					 * Small screens always show the block's tools above the
					 * canvas. The three columns' toolbar has no room for them,
					 * so Top toolbar shows them there on every screen.
					 */ }
					{ ! isPreviewMode &&
						( ! isLargeViewport ||
							( hasRail && hasFixedToolbar ) ) &&
						mode === 'visual' && (
							<BlockToolbar
								hideDragHandle
								{ ...{
									[ blockToolbarShowPlaceholderKey ]: true,
								} }
							/>
						) }
					{ ( isPreviewMode || mode === 'visual' ) && (
						<VisualEditor
							contentRef={ contentRef }
							// We should auto-focus the canvas (title) on load.
							// eslint-disable-next-line jsx-a11y/no-autofocus
							autoFocus={ autoFocus }
							iframeProps={ iframeProps }
							canAlwaysResize={ hasRail }
						/>
					) }
					{ children }
					<CollaboratorsOverlay
						postId={ postId }
						postType={ postType }
					/>
				</>
			) }
		</>
	);

	const actions = ! isPreviewMode
		? customSavePanel || (
				<SavePublishPanels
					closeEntitiesSavedStates={ closeEntitiesSavedStates }
					isEntitiesSavedStatesOpen={ entitiesSavedStatesCallback }
					// With the rail, the save panel opens in a dialog.
					isEntitiesSavedStatesInModal={ hasRail }
					setEntitiesSavedStatesCallback={
						setEntitiesSavedStatesCallback
					}
					forceIsDirtyPublishPanel={ forceIsDirty }
				/>
			)
		: undefined;

	const rootLabel = postTypeLabel
		? decodeEntities( postTypeLabel )
		: undefined;

	if ( hasRail ) {
		const isLeftOpen = !! leftTab;
		return (
			<InterfaceSkeleton
				ref={ skeletonRef }
				className={ clsx(
					'editor-editor-interface',
					'has-three-columns',
					className
				) }
				labels={ {
					...interfaceLabels,
					secondarySidebar: secondarySidebarLabel,
				} }
				secondarySidebar={
					isLeftOpen && (
						// eslint-disable-next-line jsx-a11y/no-static-element-interactions
						<div
							className="editor-three-columns__left"
							onKeyDown={ ( event ) => {
								// Over the canvas, Escape closes the column.
								if (
									! isWide &&
									event.key === 'Escape' &&
									! event.defaultPrevented
								) {
									event.preventDefault();
									closeLeft();
								}
							} }
						>
							{ isWide && (
								<ResizeHandle
									edge="end"
									label={ __( 'Resize Site and Document' ) }
									width={ leftWidth }
									min={ COLUMN_WIDTH.min }
									max={ COLUMN_WIDTH.max }
									defaultWidth={ COLUMN_WIDTH.default }
									onChange={ ( width ) =>
										setColumnWidthVariable( 'left', width )
									}
									onChangeEnd={ ( width ) =>
										saveColumnWidth( 'left', width )
									}
								/>
							) }
							<LeftColumn
								tab={ leftTab }
								onChangeTab={ changeLeftTab }
								siteViews={ rail.views }
								siteViewId={ openRailView?.id ?? null }
								onChangeSiteView={ openSiteView }
								layersViewId={ layersViewId }
								onChangeLayersView={ openLayersView }
							/>
						</div>
					)
				}
				sidebar={
					<>
						{ isWide && isRightOpen && (
							<ResizeHandle
								edge="start"
								label={ __( 'Resize Settings' ) }
								width={ rightWidth }
								min={ RIGHT_COLUMN_WIDTH.min }
								max={ RIGHT_COLUMN_WIDTH.max }
								defaultWidth={ RIGHT_COLUMN_WIDTH.default }
								onChange={ ( width ) =>
									setColumnWidthVariable( 'right', width )
								}
								onChangeEnd={ ( width ) =>
									saveColumnWidth( 'right', width )
								}
							/>
						) }
						<ComplementaryArea.Slot scope="core" />
					</>
				}
				content={
					<>
						<CanvasToolbar
							isLeftOpen={ isLeftOpen }
							onToggleLeft={ toggleLeft }
							isRightOpen={ isRightOpen }
							onToggleRight={ toggleRight }
							customSaveButton={ customSaveButton }
							forceIsDirty={ forceIsDirty }
							setEntitiesSavedStatesCallback={
								setEntitiesSavedStatesCallback
							}
							onActionPerformed={ onActionPerformed }
							hideTitle={ shouldShowStylesCanvas }
						/>
						<Notices />
						{ isRevisionsMode && mode === 'text' && (
							<RevisionsCodeDiff />
						) }
						{ isRevisionsMode && mode !== 'text' && (
							<RevisionsCanvas />
						) }
						{ ! isRevisionsMode && canvas }
						<CanvasFooter
							showBreadcrumbs={
								showBlockBreadcrumbs &&
								shouldShowBlockEditor &&
								mode === 'visual'
							}
							rootLabel={ rootLabel }
							isStylesCanvas={ shouldShowStylesCanvas }
						/>
						{ ! isWide && ( isLeftOpen || isRightOpen ) && (
							// The sidebars open over the canvas here, and
							// clicking beside them closes them.
							// eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events
							<div
								className="editor-three-columns__scrim"
								onClick={ closeOverlays }
							/>
						) }
					</>
				}
				actions={ actions }
			/>
		);
	}

	return (
		<InterfaceSkeleton
			isDistractionFree={ isDistractionFree }
			className={ clsx( 'editor-editor-interface', className, {
				'is-entity-save-view-open': !! entitiesSavedStatesCallback,
				'is-distraction-free': isDistractionFree && ! isPreviewMode,
			} ) }
			labels={ {
				...interfaceLabels,
				secondarySidebar: secondarySidebarLabel,
			} }
			header={
				! isPreviewMode && (
					<Header
						forceIsDirty={ forceIsDirty }
						setEntitiesSavedStatesCallback={
							setEntitiesSavedStatesCallback
						}
						customSaveButton={ customSaveButton }
						forceDisableBlockTools={ forceDisableBlockTools }
					/>
				)
			}
			editorNotices={ <Notices /> }
			secondarySidebar={
				! isPreviewMode &&
				mode === 'visual' &&
				( ( isInserterOpened && <InserterSidebar /> ) ||
					( isListViewOpened && <ListViewSidebar /> ) )
			}
			sidebar={
				! isPreviewMode &&
				! isDistractionFree && <ComplementaryArea.Slot scope="core" />
			}
			content={
				<>
					{ ! isDistractionFree && ! isPreviewMode && <Notices /> }
					{ canvas }
				</>
			}
			footer={
				! isPreviewMode &&
				! isDistractionFree &&
				isLargeViewport &&
				showBlockBreadcrumbs &&
				shouldShowBlockEditor &&
				mode === 'visual' && (
					<Stack
						direction="row"
						align="center"
						className="editor-editor-interface__footer"
					>
						<BlockBreadcrumb
							className="editor-editor-interface__breadcrumbs"
							rootLabelText={ rootLabel }
						/>
						{ hasCanvasWidth && <ViewportStatus /> }
					</Stack>
				)
			}
			actions={ actions }
		/>
	);
}
