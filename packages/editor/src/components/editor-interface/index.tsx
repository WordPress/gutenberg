import clsx from 'clsx';
import { InterfaceSkeleton, ComplementaryArea } from '@wordpress/interface';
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
	createPortal,
	useState,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
} from '@wordpress/element';
import type { ReactNode, Ref } from 'react';
import { decodeEntities } from '@wordpress/html-entities';
import { InlineNotices } from '@wordpress/notices';
import { ThemeProvider } from '@wordpress/theme';
import { Stack } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { DESIGN_POST_TYPES } from '../../store/constants';
import { unlock } from '../../lock-unlock';
import TemplateValidationNotice from '../template-validation-notice';
import Header from '../header';
import BrowseHeader from './browse-header';
import InserterSidebar from '../inserter-sidebar';
import LeftPanel from '../left-panel';
import ListViewSidebar from '../list-view-sidebar';
import { RailViewPanel, STYLES_RAIL_VIEW_ID } from './rail';
import type { RailProps } from './rail';
import DocumentPreviews from '../document-previews';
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

/**
 * How long a host's panel takes to slide shut, at most. The view it showed
 * leaves the page after that.
 */
const RAIL_PANEL_CLOSE_DURATION = 400;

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

export interface EditorInterfaceProps {
	className?: string;
	children?: ReactNode;
	forceIsDirty?: boolean;
	contentRef?: Ref< HTMLDivElement >;
	autoFocus?: boolean;
	customSaveButton?: ReactNode;
	customSavePanel?: ReactNode;
	iframeProps?: Record< string, unknown >;
	rail?: RailProps;
	onActionPerformed?: ( actionId: string, items: unknown[] ) => void;
}

export default function EditorInterface( {
	className,
	children,
	forceIsDirty,
	contentRef,
	autoFocus,
	customSaveButton,
	customSavePanel,
	iframeProps,
	rail,
	onActionPerformed,
}: EditorInterfaceProps ) {
	const {
		mode,
		postId,
		postType,
		isInserterOpened,
		isListViewOpened,
		isDistractionFree,
		isPreviewMode,
		showBlockBreadcrumbs,
		hasCanvasWidth,
		postTypeLabel,
		stylesPath,
		showStylebook,
		isRevisionsMode,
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
			hasCanvasWidth: getCanvasWidth() !== undefined,
			postTypeLabel: getPostTypeLabel(),
			stylesPath: getStylesPath(),
			showStylebook: getShowStylebook(),
			isRevisionsMode: _isRevisionsMode(),
			showDiff: isShowingRevisionDiff(),
		};
	}, [] );
	const { setShowRevisionDiff } = unlock( useDispatch( editorStore ) );
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );
	const registry = useRegistry();

	/*
	 * A host can draw a rail of the site's sections beside the editor, and
	 * pass them here. While one is open, the editor steps back to a preview
	 * of the document: its own panels close, and its header only holds what
	 * a preview needs. The section's panel is drawn in the place the host
	 * keeps for it, or in the secondary sidebar when it keeps none.
	 */
	const hasRail = !! rail && ! isDistractionFree;
	const openRailView = hasRail
		? rail.views.find( ( view ) => view.id === rail.openViewId )
		: undefined;
	const openRailViewId = openRailView?.id;
	const isBrowsing = !! openRailView;
	const railPanelContainer = rail?.panelContainer;
	const railRef = useRef( rail );
	// Declared before the effects that read it, so they see this render's.
	useLayoutEffect( () => {
		railRef.current = rail;
	} );

	const closeRailView = () => {
		// The host knows which of its rail's items to hand focus back to.
		if ( rail?.onCloseView ) {
			rail.onCloseView();
		} else {
			rail?.onChangeView( null );
		}
	};

	// Opening one of the site's views closes the inserter and List View,
	// which would otherwise stay in front of it.
	useEffect( () => {
		if ( openRailViewId ) {
			setIsInserterOpened( false );
			setIsListViewOpened( false );
		}
	}, [ openRailViewId, setIsInserterOpened, setIsListViewOpened ] );

	// Opening the inserter or List View, from the header or anywhere else,
	// such as a block's inserter or a shortcut, closes the site's open view.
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

	// Runs unconditionally so join/leave/save notifications are dispatched
	// regardless of viewport width or whether the header centre area is visible.
	useCollaboratorNotifications( postId as number | null, postType! );

	const isLargeViewport = useViewportMatch( 'medium' );
	let secondarySidebarLabel: string = __( 'Block Library' );
	if ( openRailView ) {
		secondarySidebarLabel = openRailView.label;
	} else if ( hasRail ) {
		// One panel holds both, a section each.
		secondarySidebarLabel = __( 'Insert and structure' );
	} else if ( isListViewOpened ) {
		secondarySidebarLabel = __( 'Document Overview' );
	}

	// In the place a host keeps for it, the panel slides shut once its view
	// closes, so the view stays in it until it has.
	const [ railPanelViewId, setRailPanelViewId ] = useState( openRailViewId );
	if ( openRailViewId && openRailViewId !== railPanelViewId ) {
		setRailPanelViewId( openRailViewId );
	}
	useEffect( () => {
		if ( openRailViewId || ! railPanelViewId ) {
			return;
		}
		const timeout = setTimeout(
			() => setRailPanelViewId( undefined ),
			RAIL_PANEL_CLOSE_DURATION
		);
		return () => clearTimeout( timeout );
	}, [ openRailViewId, railPanelViewId ] );
	const railPanelView = railPanelContainer
		? rail?.views.find( ( view ) => view.id === railPanelViewId )
		: openRailView;
	const railPanel = railPanelView && (
		<RailViewPanel
			key={ railPanelView.id }
			view={ railPanelView }
			onClose={ closeRailView }
		/>
	);
	const shouldShowStylesCanvas =
		showStylebook || stylesPath?.startsWith( '/revisions' );
	const shouldShowBlockEditor = ! shouldShowStylesCanvas;

	/*
	 * Beside Styles, the preview can zoom out to all of the site's
	 * documents, to see what a change of styles does to each, and zoom back
	 * into the one that is chosen. That takes a host that can open them.
	 */
	const canPreviewDocuments =
		openRailViewId === STYLES_RAIL_VIEW_ID &&
		!! rail?.onOpenDocument &&
		shouldShowBlockEditor &&
		! isRevisionsMode;
	const [ documentPreviews, setDocumentPreviews ] = useState<
		'closed' | 'open' | 'closing'
	>( 'closed' );
	if ( documentPreviews !== 'closed' && ! canPreviewDocuments ) {
		setDocumentPreviews( 'closed' );
	}
	const documentPreviewsButtonRef = useRef< HTMLButtonElement >( null );
	const toggleDocumentPreviews = () =>
		setDocumentPreviews(
			documentPreviews === 'closed' ? 'open' : 'closing'
		);
	const startClosingDocumentPreviews = useCallback(
		() => setDocumentPreviews( 'closing' ),
		[]
	);
	const closeDocumentPreviews = useCallback( () => {
		setDocumentPreviews( 'closed' );
		// The document that was chosen is gone, with the others.
		documentPreviewsButtonRef.current?.focus();
	}, [] );

	/*
	 * A previewed page or post is browsed as the site is: its links open
	 * the page or the post they lead to, in its place. A template or a
	 * pattern is no place on the site, and its links may lead nowhere yet,
	 * so they stay as they are. The homepage is a place on the site even
	 * where a template draws it.
	 */
	const canFollowLinks =
		isBrowsing &&
		!! rail?.onOpenDocument &&
		documentPreviews === 'closed' &&
		( !! rail?.isHomepage || ! DESIGN_POST_TYPES.includes( postType! ) );
	const previewNavigation =
		canFollowLinks && rail?.onOpenDocument
			? {
					onOpenDocument: rail.onOpenDocument,
					onOpenHomepage: rail.onOpenHomepage,
				}
			: undefined;

	// Local state for save panel.
	// Note 'truthy' callback implies an open panel.
	const [ entitiesSavedStatesCallback, setEntitiesSavedStatesCallback ] =
		useState< boolean | ( ( arg?: unknown ) => void ) >( false );
	const closeEntitiesSavedStates = useCallback(
		( arg?: unknown ) => {
			if ( typeof entitiesSavedStatesCallback === 'function' ) {
				entitiesSavedStatesCallback( arg );
			}
			setEntitiesSavedStatesCallback( false );
		},
		[ entitiesSavedStatesCallback ]
	);

	// When in revisions mode, render the revisions interface.
	if ( isRevisionsMode ) {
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

	return (
		<InterfaceSkeleton
			isDistractionFree={ isDistractionFree }
			className={ clsx( 'editor-editor-interface', className, {
				'is-entity-save-view-open': !! entitiesSavedStatesCallback,
				'is-distraction-free': isDistractionFree && ! isPreviewMode,
				// Beside a host's rail the header is slim, and what lines
				// up with it follows.
				'has-compact-header': !! rail,
			} ) }
			labels={ {
				...interfaceLabels,
				secondarySidebar: secondarySidebarLabel,
			} }
			header={
				( isBrowsing && (
					<BrowseHeader
						onEdit={ closeRailView }
						previewHistory={ rail?.previewHistory }
						onToggleAllDocuments={
							canPreviewDocuments
								? toggleDocumentPreviews
								: undefined
						}
						isShowingAllDocuments={ documentPreviews === 'open' }
						allDocumentsButtonRef={ documentPreviewsButtonRef }
						onActionPerformed={ onActionPerformed }
					/>
				) ) ||
				( ! isPreviewMode && (
					<Header
						forceIsDirty={ forceIsDirty }
						setEntitiesSavedStatesCallback={
							setEntitiesSavedStatesCallback as () => void
						}
						customSaveButton={ customSaveButton }
						isCompact={ !! rail }
						onActionPerformed={ onActionPerformed }
					/>
				) )
			}
			editorNotices={ <Notices /> }
			secondarySidebar={
				isBrowsing
					? ! railPanelContainer && railPanel
					: ! isPreviewMode &&
						mode === 'visual' &&
						( hasRail
							? ( isInserterOpened || isListViewOpened ) && (
									<LeftPanel />
								)
							: ( isInserterOpened && <InserterSidebar /> ) ||
								( isListViewOpened && <ListViewSidebar /> ) )
			}
			sidebar={
				! isPreviewMode &&
				! isBrowsing &&
				! isDistractionFree && <ComplementaryArea.Slot scope="core" />
			}
			content={
				<>
					{ railPanel &&
						railPanelContainer &&
						createPortal( railPanel, railPanelContainer ) }
					{ ! isDistractionFree && ! isPreviewMode && <Notices /> }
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
							{ ! isPreviewMode &&
								! isLargeViewport &&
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
									previewNavigation={ previewNavigation }
								/>
							) }
							{ children }
							{ ! isPreviewMode && (
								<CollaboratorsOverlay
									postId={ postId as number | null }
									postType={ postType! }
								/>
							) }
							{ documentPreviews !== 'closed' &&
								canPreviewDocuments &&
								rail?.onOpenDocument && (
									<DocumentPreviews
										recentDocuments={
											rail?.recentDocuments
										}
										onOpenDocument={ rail?.onOpenDocument }
										isClosing={
											documentPreviews === 'closing'
										}
										onClosing={
											startClosingDocumentPreviews
										}
										onClosed={ closeDocumentPreviews }
									/>
								) }
						</>
					) }
				</>
			}
			footer={
				// A preview has no block to say the place of: only the
				// width it is previewed at, when one is set.
				( ! isPreviewMode || ( isBrowsing && hasCanvasWidth ) ) &&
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
						{ ! isPreviewMode && (
							<BlockBreadcrumb
								className="editor-editor-interface__breadcrumbs"
								rootLabelText={
									postTypeLabel
										? decodeEntities( postTypeLabel )
										: undefined
								}
							/>
						) }
						{ hasCanvasWidth && <ViewportStatus /> }
					</Stack>
				)
			}
			actions={
				! isPreviewMode
					? customSavePanel || (
							<SavePublishPanels
								closeEntitiesSavedStates={
									closeEntitiesSavedStates
								}
								isEntitiesSavedStatesOpen={
									entitiesSavedStatesCallback as boolean
								}
								setEntitiesSavedStatesCallback={
									setEntitiesSavedStatesCallback
								}
								forceIsDirtyPublishPanel={ forceIsDirty }
							/>
						)
					: undefined
			}
		/>
	);
}
