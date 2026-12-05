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
	useState,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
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
import Rail, { RailContext, RailViewPanel } from './rail';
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
	 * A host can pass views of its own for a rail of the site's views, which
	 * the header's Site toggle shows and hides. The rail shows while one of
	 * its views is open in the secondary sidebar, where the inserter and List
	 * View also open, one at a time.
	 */
	const hasRail = !! rail && ! isPreviewMode && ! isDistractionFree;
	const openRailView = hasRail
		? rail.views.find( ( view ) => view.id === rail.openViewId )
		: undefined;
	const railRef = useRef( rail );
	// The view the Site toggle reopens: the last one open.
	const lastRailViewIdRef = useRef( null );
	const siteToggleRef = useRef( null );
	// Declared before the effects that read it, so they see this render's.
	useLayoutEffect( () => {
		railRef.current = rail;
		if ( openRailView ) {
			lastRailViewIdRef.current = openRailView.id;
		}
	} );

	const isSiteOpen = !! openRailView;
	const railToggle = useMemo( () => {
		if ( ! hasRail ) {
			return null;
		}
		return {
			isOpen: isSiteOpen,
			toggleRef: siteToggleRef,
			toggle: () => {
				const current = railRef.current;
				if ( ! current?.views.length ) {
					return;
				}
				if ( isSiteOpen ) {
					current.onChangeView( null );
					return;
				}
				const lastId = lastRailViewIdRef.current;
				setIsInserterOpened( false );
				setIsListViewOpened( false );
				current.onChangeView(
					current.views.some( ( view ) => view.id === lastId )
						? lastId
						: current.views[ 0 ].id
				);
			},
		};
	}, [ hasRail, isSiteOpen, setIsInserterOpened, setIsListViewOpened ] );
	const closeSite = () => {
		rail.onChangeView( null );
		siteToggleRef.current?.focus();
	};

	// Opening the inserter or List View, from the header or anywhere else,
	// such as a block's inserter or a shortcut, closes the site's views.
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
	useCollaboratorNotifications( postId, postType );

	const isLargeViewport = useViewportMatch( 'medium' );
	let secondarySidebarLabel = __( 'Block Library' );
	if ( isListViewOpened ) {
		secondarySidebarLabel = __( 'Document Overview' );
	} else if ( openRailView ) {
		secondarySidebarLabel = openRailView.label;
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
		<RailContext.Provider value={ railToggle }>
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
				rail={
					openRailView && (
						<Rail
							views={ rail.views }
							openViewId={ openRailView?.id ?? null }
							onChangeView={ rail.onChangeView }
						/>
					)
				}
				secondarySidebar={
					! isPreviewMode &&
					( ( mode === 'visual' &&
						( ( isInserterOpened && <InserterSidebar /> ) ||
							( isListViewOpened && <ListViewSidebar /> ) ) ) ||
						( openRailView && (
							<RailViewPanel
								key={ openRailView.id }
								view={ openRailView }
								onClose={ closeSite }
							/>
						) ) )
				}
				sidebar={
					! isPreviewMode &&
					! isDistractionFree && (
						<ComplementaryArea.Slot scope="core" />
					)
				}
				content={
					<>
						{ ! isDistractionFree && ! isPreviewMode && (
							<Notices />
						) }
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
								rootLabelText={
									postTypeLabel
										? decodeEntities( postTypeLabel )
										: undefined
								}
							/>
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
										entitiesSavedStatesCallback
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
		</RailContext.Provider>
	);
}
