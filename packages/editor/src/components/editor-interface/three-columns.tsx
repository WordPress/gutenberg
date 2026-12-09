/**
 * The site editor's three-column layout: a left column of the site's views
 * and the document's layers, the canvas with a toolbar above it and a bar
 * below it, and the settings sidebar on the right.
 */
import {
	BlockBreadcrumb,
	__experimentalListView as ListView,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	privateApis as coreDataPrivateApis,
	store as coreStore,
} from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, _x, isRTL, sprintf } from '@wordpress/i18n';
import {
	backup,
	chevronDown,
	chevronDownSmall,
	chevronLeft,
	chevronRight,
	cog,
	drawerLeft,
	drawerRight,
	layout,
	brush,
	listView,
	moreHorizontal,
	navigation,
	page,
	plus,
	post,
	symbol,
	symbolFilled,
	tableOfContents,
} from '@wordpress/icons';
import {
	// The layout is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
	Tabs,
	Text,
} from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import {
	DEVICE_TYPE_METADATA,
	getCanvasWidthByDeviceType,
} from '../../utils/device-type';
import EditorHistoryRedo from '../editor-history/redo';
import EditorHistoryUndo from '../editor-history/undo';
import InserterSidebar from '../inserter-sidebar';
import ListViewOutline from '../list-view-sidebar/list-view-outline';
import MoreMenu from '../more-menu';
import PostActions from '../post-actions';
import DiscardChangesDialog, { useHasUnsavedChanges } from '../discard-changes';
import PostPublishButtonOrToggle from '../post-publish-button/post-publish-button-or-toggle';
import PostSavedState from '../post-saved-state';
import { DocumentSettingsSlot } from '../sidebar';
import DesignPanel, { useDesignKind } from './design-panel';
import Rail, { RailViewPanel } from './rail';
import { getDisplayDate } from '../post-revisions-timeline';
import RevisionsPanel, {
	RevisionsPanelActions,
	useHasRevisions,
} from './revisions-panel';
import type { RailView } from './rail';

const { getTemplateInfo } = unlock( coreDataPrivateApis );

export type LeftColumnTab = 'site' | 'layers';

/**
 * The document's blocks as a tree, which takes blocks dragged onto it.
 */
function LayersListView() {
	const [ dropZoneElement, setDropZoneElement ] =
		useState< HTMLElement | null >( null );
	return (
		<div
			className="editor-list-view-sidebar__list-view-panel-content"
			ref={ setDropZoneElement }
		>
			<ListView dropZoneElement={ dropZoneElement } />
		</div>
	);
}

/**
 * The document's settings, which the settings sidebar leaves to the left
 * column.
 */
function DocumentSettings() {
	return (
		<div className="editor-sidebar__panel editor-document-settings">
			<DocumentSettingsSlot />
		</div>
	);
}

/**
 * The List View's "+", which switches to the inserter.
 */
function LayersListViewActions() {
	const { setIsInserterOpened } = useDispatch( editorStore );
	return (
		<IconButton
			icon={ plus }
			label={ __( 'Add block' ) }
			size="compact"
			variant="minimal"
			tone="neutral"
			onClick={ () => setIsInserterOpened( true ) }
		/>
	);
}

/**
 * The views of the Document tab, about the document being edited.
 */
export const LAYERS_VIEWS: RailView[] = [
	{
		id: 'settings',
		label: __( 'Settings' ),
		icon: cog,
		component: DocumentSettings,
		hasOwnTitle: true,
	},
	{
		id: 'list-view',
		label: _x( 'List View', 'Post overview' ),
		icon: listView,
		component: LayersListView,
		actions: LayersListViewActions,
	},
	{
		id: 'outline',
		label: _x( 'Outline', 'Post overview' ),
		icon: tableOfContents,
		component: ListViewOutline,
	},
	{
		id: 'insert',
		label: __( 'Insert' ),
		icon: plus,
		component: InserterSidebar,
	},
];

/**
 * The document's design, for what can have one.
 */
const DESIGN_VIEW: RailView = {
	id: 'design',
	label: __( 'Design' ),
	icon: brush,
	component: DesignPanel,
};

/**
 * The document's saved versions, for what has any.
 */
export const REVISIONS_VIEW: RailView = {
	id: 'revisions',
	label: __( 'Revisions' ),
	icon: backup,
	component: RevisionsPanel,
	actions: RevisionsPanelActions,
};

interface LeftColumnProps {
	tab: LeftColumnTab;
	onChangeTab: ( tab: LeftColumnTab ) => void;
	siteViews: RailView[];
	siteViewId: string | null;
	onChangeSiteView: ( id: string ) => void;
	layersViewId: string;
	onChangeLayersView: ( id: string ) => void;
}

/**
 * The left column: a switch between the site's views and the document's
 * layers, each a rail of views beside the open view's panel.
 *
 * @param props                    Component props.
 * @param props.tab                The open tab.
 * @param props.onChangeTab        Opens a tab.
 * @param props.siteViews          The site's views, from the host.
 * @param props.siteViewId         The site view that is open.
 * @param props.onChangeSiteView   Opens a site view.
 * @param props.layersViewId       The layers view that is open.
 * @param props.onChangeLayersView Opens a layers view.
 */
export function LeftColumn( {
	tab,
	onChangeTab,
	siteViews,
	siteViewId,
	onChangeSiteView,
	layersViewId,
	onChangeLayersView,
}: LeftColumnProps ) {
	const siteView =
		siteViews.find( ( view ) => view.id === siteViewId ) ?? siteViews[ 0 ];
	// Revisions and Design come last, so the views before them keep their
	// places whether or not the document has them.
	const hasDesign = !! useDesignKind();
	const hasRevisions = useHasRevisions();
	const layersViews = useMemo(
		() => [
			...LAYERS_VIEWS,
			...( hasRevisions ? [ REVISIONS_VIEW ] : [] ),
			...( hasDesign ? [ DESIGN_VIEW ] : [] ),
		],
		[ hasDesign, hasRevisions ]
	);
	const layersView =
		layersViews.find( ( view ) => view.id === layersViewId ) ??
		layersViews[ 0 ];

	return (
		<Tabs.Root
			className="editor-left-column"
			value={ tab }
			onValueChange={ ( value ) => onChangeTab( value as LeftColumnTab ) }
		>
			<div className="editor-left-column__header">
				<Tabs.List className="editor-segmented-tabs">
					<Tabs.Tab value="site">{ __( 'Site' ) }</Tabs.Tab>
					<Tabs.Tab value="layers">{ __( 'Document' ) }</Tabs.Tab>
				</Tabs.List>
			</div>
			<Tabs.Panel
				value="site"
				className="editor-left-column__body"
				tabIndex={ -1 }
			>
				<Rail
					views={ siteViews }
					openViewId={ siteView?.id ?? null }
					onChangeView={ ( id ) => id && onChangeSiteView( id ) }
				/>
				{ siteView && (
					<RailViewPanel key={ siteView.id } view={ siteView } />
				) }
			</Tabs.Panel>
			<Tabs.Panel
				value="layers"
				className="editor-left-column__body"
				tabIndex={ -1 }
			>
				<Rail
					views={ layersViews }
					openViewId={ layersView.id }
					onChangeView={ ( id ) => id && onChangeLayersView( id ) }
				/>
				<RailViewPanel key={ layersView.id } view={ layersView } />
			</Tabs.Panel>
		</Tabs.Root>
	);
}

const ICON_BY_POST_TYPE: Record< string, React.JSX.Element > = {
	page,
	post,
	wp_template: layout,
	wp_template_part: symbolFilled,
	wp_block: symbol,
	wp_navigation: navigation,
};

interface TrailItem {
	postType: string;
	postId: string;
}

/**
 * An entity's title as the editor shows it: a template by its type's name,
 * anything else by its own title.
 *
 * @param select   The registry's select.
 * @param postType The entity's post type.
 * @param postId   The entity's ID.
 * @return The title, decoded.
 */
function getEntityTitle(
	select: ( store: unknown ) => any,
	postType: string,
	postId: string | number
): string {
	const { getEditedEntityRecord, getCurrentTheme } = select( coreStore );
	const record = getEditedEntityRecord( 'postType', postType, postId ) as
		{ title?: string } | undefined;
	let title = record?.title;
	if ( postType === 'wp_template' ) {
		const { default_template_types: templateTypes = [] } =
			( getCurrentTheme() as { default_template_types?: unknown[] } ) ??
			{};
		title = getTemplateInfo( { templateTypes, template: record } ).title;
	}
	return typeof title === 'string' && title
		? decodeEntities( title )
		: __( 'No title' );
}

/**
 * The documents navigated through to reach the open one, outermost first,
 * each a way back to it. Past two, the middle ones fold into a menu so the
 * trail stays on one line.
 *
 * @param props            Component props.
 * @param props.trail      The documents, outermost first.
 * @param props.onNavigate Opens the document at an index of the trail.
 */
function DocumentTrail( {
	trail,
	onNavigate,
}: {
	trail: TrailItem[];
	onNavigate: ( index: number ) => void;
} ) {
	const titles = useSelect(
		( select ) =>
			trail.map( ( { postType, postId } ) =>
				getEntityTitle( select, postType, postId )
			),
		[ trail ]
	);
	const separator = (
		<span className="editor-canvas-toolbar__trail-separator" aria-hidden>
			/
		</span>
	);
	const link = ( index: number ) => (
		<Button
			variant="minimal"
			tone="neutral"
			size="compact"
			className="editor-canvas-toolbar__trail-item"
			onClick={ () => onNavigate( index ) }
		>
			<Text
				variant="body-md"
				className="editor-canvas-toolbar__title-text"
			>
				{ titles[ index ] }
			</Text>
		</Button>
	);
	const lastIndex = trail.length - 1;
	const folded = trail.length > 2 ? trail.slice( 1, lastIndex ) : [];

	return (
		<nav
			className="editor-canvas-toolbar__trail"
			aria-label={ __( 'Documents opened from' ) }
		>
			{ link( 0 ) }
			{ separator }
			{ folded.length > 0 && (
				<>
					<Menu.Root modal={ false }>
						<Menu.Trigger
							render={
								<IconButton
									icon={ moreHorizontal }
									label={ __( 'More documents' ) }
									size="compact"
									variant="minimal"
									tone="neutral"
								/>
							}
						/>
						<Menu.Popup
							positioner={
								<Menu.Positioner side="bottom" align="start" />
							}
						>
							{ folded.map( ( item, offset ) => (
								<Menu.Item
									key={ `${ item.postType }:${ item.postId }` }
									onClick={ () => onNavigate( offset + 1 ) }
								>
									<Menu.ItemLabel>
										{ titles[ offset + 1 ] }
									</Menu.ItemLabel>
								</Menu.Item>
							) ) }
						</Menu.Popup>
					</Menu.Root>
					{ separator }
				</>
			) }
			{ lastIndex > 0 && (
				<>
					{ link( lastIndex ) }
					{ separator }
				</>
			) }
		</nav>
	);
}

/**
 * The open document's title, with an icon for its type. It opens the
 * document's actions, the same as the menu in its settings.
 *
 * A document opened from another — a template part from the page using it,
 * say — is shown at the end of the trail that led to it, with a button back
 * up one level.
 *
 * @param props                   Component props.
 * @param props.onActionPerformed Called after an action.
 */
function DocumentTitle( {
	onActionPerformed,
}: {
	onActionPerformed?: ( ...args: unknown[] ) => void;
} ) {
	const {
		title,
		savedTitle,
		icon,
		postType,
		postId,
		trail,
		onNavigateToTrail,
		onBack,
		revisionDate,
	} = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId, getEditorSettings } =
			select( editorStore );
		const type = getCurrentPostType() as string;
		const id = getCurrentPostId() as number | string;
		const settings = getEditorSettings() as {
			entityTrail?: TrailItem[];
			onNavigateToEntityTrail?: ( index: number ) => void;
			onNavigateToPreviousEntityRecord?: () => void;
		};
		// The saved title, which a discard goes back to.
		const saved = select( coreStore ).getEntityRecord(
			'postType',
			type,
			id
		) as { title?: { raw?: string; rendered?: string } } | undefined;
		const rawSavedTitle = saved?.title?.raw ?? saved?.title?.rendered;
		const editedTitle = getEntityTitle( select, type, id );
		return {
			title: editedTitle,
			savedTitle:
				type !== 'wp_template' && rawSavedTitle
					? decodeEntities( rawSavedTitle )
					: editedTitle,
			icon: ICON_BY_POST_TYPE[ type ] ?? page,
			postType: type,
			postId: id,
			trail: settings.entityTrail,
			onNavigateToTrail: settings.onNavigateToEntityTrail,
			onBack: settings.onNavigateToPreviousEntityRecord,
			// The version previewed, if it isn't the one being edited.
			revisionDate: (
				unlock( select( editorStore ) ).getCurrentRevision() as
					{ date?: string } | null | undefined
			 )?.date,
		};
	}, [] );
	const hasUnsavedChanges = useHasUnsavedChanges( postType, postId );
	const [ isDiscarding, setIsDiscarding ] = useState( false );
	// Marks the document as unsaved, like its row in the left column.
	const unsavedMark = hasUnsavedChanges && (
		<span
			className="editor-canvas-toolbar__unsaved"
			role="img"
			aria-label={ __( 'Unsaved changes' ) }
		/>
	);

	return (
		<div className="editor-canvas-toolbar__title">
			{ onBack && (
				<IconButton
					icon={ isRTL() ? chevronRight : chevronLeft }
					label={ __( 'Back' ) }
					size="compact"
					variant="minimal"
					tone="neutral"
					onClick={ onBack }
				/>
			) }
			{ !! trail?.length && onNavigateToTrail && (
				<DocumentTrail
					trail={ trail }
					onNavigate={ onNavigateToTrail }
				/>
			) }
			<h1 className="editor-canvas-toolbar__heading">
				<PostActions
					postType={ postType }
					postId={ postId }
					onActionPerformed={ onActionPerformed }
					align="center"
					// With no actions there is nothing to open, so the
					// title is plain text rather than a disabled button.
					fallback={
						<span className="editor-canvas-toolbar__title-static">
							<Icon icon={ icon } size={ 24 } />
							<Text
								variant="body-md"
								className="editor-canvas-toolbar__title-text"
							>
								{ title }
							</Text>
							{ unsavedMark }
						</span>
					}
					extraItems={
						hasUnsavedChanges && ! revisionDate
							? [
									{
										label: __( 'Discard changes…' ),
										onClick: () => setIsDiscarding( true ),
									},
								]
							: []
					}
					trigger={
						<Button
							variant="minimal"
							tone="neutral"
							size="compact"
							className="editor-canvas-toolbar__title-button"
						>
							<Icon icon={ icon } size={ 24 } />
							<Text
								variant="body-md"
								className="editor-canvas-toolbar__title-text"
							>
								{ title }
							</Text>
							{ unsavedMark }
							<Icon icon={ chevronDownSmall } size={ 24 } />
						</Button>
					}
				/>
				{ !! revisionDate && (
					<Text
						variant="body-md"
						className="editor-canvas-toolbar__revision"
					>
						{ getDisplayDate( revisionDate ) }
					</Text>
				) }
			</h1>
			<DiscardChangesDialog
				postType={ postType }
				postId={ isDiscarding ? postId : undefined }
				title={ savedTitle }
				onClose={ () => setIsDiscarding( false ) }
			/>
		</div>
	);
}

/**
 * Takes the place of Save while a revision is previewed: restoring it is
 * the one change to make there.
 */
function RestoreRevisionButton() {
	const canRestore = useSelect( ( select ) => {
		const editor = unlock( select( editorStore ) );
		return (
			editor.isViewingBrowserBackup() || !! editor.getCurrentRevision()
		);
	}, [] );
	const { loadRevisionAsEdits } = unlock( useDispatch( editorStore ) );
	return (
		<Button
			className="editor-canvas-toolbar__restore"
			variant="solid"
			size="compact"
			disabled={ ! canRestore }
			onClick={ () => loadRevisionAsEdits() }
		>
			{ __( 'Restore' ) }
		</Button>
	);
}

interface CanvasToolbarProps {
	isLeftOpen: boolean;
	onToggleLeft: () => void;
	isRightOpen: boolean;
	onToggleRight: () => void;
	customSaveButton?: React.ReactNode;
	forceIsDirty?: boolean;
	setEntitiesSavedStatesCallback: ( callback: unknown ) => void;
	onActionPerformed?: ( ...args: unknown[] ) => void;
	hideTitle?: boolean;
}

/**
 * The bar above the canvas: the sidebar toggles, undo and redo, the
 * document's title and the Save button.
 *
 * @param props                                Component props.
 * @param props.isLeftOpen                     Whether the left column is open.
 * @param props.onToggleLeft                   Shows or hides the left column.
 * @param props.isRightOpen                    Whether the settings are open.
 * @param props.onToggleRight                  Shows or hides the settings.
 * @param props.customSaveButton               A save button of the host's.
 * @param props.forceIsDirty                   Whether to treat the document as
 *                                             changed.
 * @param props.setEntitiesSavedStatesCallback Opens the save panel.
 * @param props.onActionPerformed              Called after a document action.
 * @param props.hideTitle                      Whether to leave out the
 *                                             document's title, such as while
 *                                             the canvas shows the Style Book.
 */
export function CanvasToolbar( {
	isLeftOpen,
	onToggleLeft,
	isRightOpen,
	onToggleRight,
	customSaveButton,
	forceIsDirty,
	setEntitiesSavedStatesCallback,
	onActionPerformed,
	hideTitle = false,
}: CanvasToolbarProps ) {
	const isRevisionsMode = useSelect(
		( select ) => unlock( select( editorStore ) ).isRevisionsMode(),
		[]
	);
	return (
		<div className="editor-canvas-toolbar">
			<div className="editor-canvas-toolbar__start">
				<IconButton
					icon={ isRTL() ? drawerRight : drawerLeft }
					label={ __( 'Site and document' ) }
					size="compact"
					variant="minimal"
					tone="neutral"
					aria-pressed={ isLeftOpen }
					onClick={ onToggleLeft }
				/>
				{ ! isRevisionsMode && (
					<>
						<EditorHistoryUndo size="compact" />
						<EditorHistoryRedo size="compact" />
					</>
				) }
			</div>
			{ hideTitle ? (
				// Keeps the middle of the bar's grid, so the end stays put.
				<div />
			) : (
				<DocumentTitle onActionPerformed={ onActionPerformed } />
			) }
			<div className="editor-canvas-toolbar__end">
				{ isRevisionsMode && <RestoreRevisionButton /> }
				{ ! isRevisionsMode && ! customSaveButton && (
					// Save draft, for drafts and pending posts. It shows
					// nothing for anything else.
					<PostSavedState forceIsDirty={ forceIsDirty } />
				) }
				{ ! isRevisionsMode &&
					( customSaveButton || (
						<PostPublishButtonOrToggle
							forceIsDirty={ forceIsDirty }
							setEntitiesSavedStatesCallback={
								setEntitiesSavedStatesCallback
							}
						/>
					) ) }
				<IconButton
					icon={ isRTL() ? drawerLeft : drawerRight }
					label={ __( 'Settings' ) }
					size="compact"
					variant="minimal"
					tone="neutral"
					aria-pressed={ isRightOpen }
					onClick={ onToggleRight }
				/>
			</div>
		</div>
	);
}

const DEVICE_TYPES = [ 'Mobile', 'Tablet', 'Desktop' ] as const;

/**
 * Buttons that preview the canvas at each device's width.
 *
 * @param props          Component props.
 * @param props.disabled Whether previewing is unavailable.
 */
function DevicePreview( { disabled }: { disabled: boolean } ) {
	const { deviceType, customWidth } = useSelect( ( select ) => {
		const _deviceType = select( editorStore ).getDeviceType();
		const canvasWidth = unlock( select( editorStore ) ).getCanvasWidth();
		const viewportSettings = unlock(
			select( blockEditorStore )
		).getSettings().__experimentalFeatures?.viewport;
		return {
			deviceType: _deviceType,
			// A width dragged to, rather than one of the devices'.
			customWidth:
				typeof canvasWidth === 'number' &&
				canvasWidth !==
					getCanvasWidthByDeviceType( _deviceType, viewportSettings )
					? Math.round( canvasWidth )
					: undefined,
		};
	}, [] );
	const { setDeviceType } = useDispatch( editorStore );
	const { resetZoomLevel } = unlock( useDispatch( blockEditorStore ) );
	return (
		<div className="editor-canvas-footer__devices">
			{ DEVICE_TYPES.map( ( type ) => (
				<IconButton
					key={ type }
					icon={ DEVICE_TYPE_METADATA[ type ].icon }
					label={ DEVICE_TYPE_METADATA[ type ].label }
					size="compact"
					variant="minimal"
					tone="neutral"
					disabled={ disabled }
					aria-pressed={ deviceType === type }
					onClick={ () => {
						setDeviceType( type );
						resetZoomLevel();
					} }
				/>
			) ) }
			{ customWidth !== undefined && (
				<Text
					variant="body-sm"
					className="editor-canvas-footer__custom-width"
				>
					{ sprintf(
						/* translators: %d: The canvas's width in pixels. */
						__( '%dpx' ),
						customWidth
					) }
				</Text>
			) }
		</div>
	);
}

/**
 * A menu for the canvas's zoom: at full size, or zoomed out to show whole
 * sections.
 *
 * @param props          Component props.
 * @param props.disabled Whether zooming is unavailable.
 */
function ZoomMenu( { disabled }: { disabled: boolean } ) {
	const isZoomOut = useSelect(
		( select ) => unlock( select( blockEditorStore ) ).isZoomOut(),
		[]
	);
	const { resetZoomLevel, setZoomLevel } = unlock(
		useDispatch( blockEditorStore )
	);
	const value = isZoomOut ? 'out' : 'full';
	return (
		<Menu.Root modal={ false }>
			<Menu.Trigger
				disabled={ disabled }
				render={
					<Button variant="minimal" tone="neutral" size="compact" />
				}
			>
				{ isZoomOut ? __( 'Zoom out' ) : __( '100%' ) }
				<Icon icon={ chevronDown } size={ 24 } />
			</Menu.Trigger>
			<Menu.Popup
				positioner={ <Menu.Positioner side="top" align="end" /> }
			>
				<Menu.RadioGroup
					value={ value }
					onValueChange={ ( next: string ) => {
						if ( next === 'out' ) {
							setZoomLevel( 'auto-scaled' );
						} else {
							resetZoomLevel();
						}
					} }
				>
					<Menu.RadioItem value="full">
						<Menu.ItemLabel>{ __( '100%' ) }</Menu.ItemLabel>
					</Menu.RadioItem>
					<Menu.RadioItem value="out">
						<Menu.ItemLabel>{ __( 'Zoom out' ) }</Menu.ItemLabel>
					</Menu.RadioItem>
				</Menu.RadioGroup>
			</Menu.Popup>
		</Menu.Root>
	);
}

/**
 * The bar below the canvas: the selected block's breadcrumbs, then device
 * previews, the zoom and the editor's options.
 *
 * @param props                 Component props.
 * @param props.showBreadcrumbs Whether to show the breadcrumbs.
 * @param props.rootLabel       The breadcrumbs' first item, the document type.
 * @param props.isStylesCanvas  Whether the canvas shows styles, not blocks.
 */
export function CanvasFooter( {
	showBreadcrumbs,
	rootLabel,
	isStylesCanvas,
}: {
	showBreadcrumbs: boolean;
	rootLabel?: string;
	isStylesCanvas: boolean;
} ) {
	const canZoomOut = useSelect( ( select ) => {
		const postType = select( editorStore ).getCurrentPostType() as string;
		return (
			[ 'post', 'page', 'wp_template' ].includes( postType ) &&
			!! unlock( select( blockEditorStore ) ).getSectionRootClientId()
		);
	}, [] );
	return (
		<div className="editor-canvas-footer">
			<div className="editor-canvas-footer__breadcrumbs">
				{ showBreadcrumbs && (
					<BlockBreadcrumb rootLabelText={ rootLabel } />
				) }
			</div>
			<DevicePreview disabled={ isStylesCanvas } />
			<ZoomMenu disabled={ isStylesCanvas || ! canZoomOut } />
			<MoreMenu />
		</div>
	);
}
