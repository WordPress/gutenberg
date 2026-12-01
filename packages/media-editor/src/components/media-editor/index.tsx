import clsx from 'clsx';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Modal,
	Spinner as WCSpinner,
	__experimentalConfirmDialog as ConfirmDialog,
	__unstableAnimatePresence as AnimatePresence,
	__unstableMotion as motion,
	Slot,
	SlotFillProvider,
} from '@wordpress/components';
import { Stack, Tabs, VisuallyHidden } from '@wordpress/ui';
import { PluginArea } from '@wordpress/plugins';
import { useReducedMotion, useViewportMatch } from '@wordpress/compose';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { NavigableRegion } from '@wordpress/admin-ui';
import {
	createContext,
	createPortal,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import {
	backup,
	close,
	drawerRight,
	keyboard,
	moreVertical,
	redo,
	undo,
} from '@wordpress/icons';
import {
	displayShortcut,
	isAppleOS,
	isKeyboardEvent,
	withIgnoreIMEEvents,
} from '@wordpress/keycodes';
import { SnackbarNotices, store as noticesStore } from '@wordpress/notices';
import { inertValue } from '@wordpress/react-inert-value';
import type { Action, ActionModal, Field, Form } from '@wordpress/dataviews';
import type {
	KeyboardEvent as ReactKeyboardEvent,
	ReactElement,
	ReactNode,
} from 'react';
import type { AspectRatioPreset } from '../../state/aspect-ratio-presets';
import { MediaEditorProvider } from '../media-editor-provider';
import type { Media } from '../media-editor-provider';
import MediaPreview from '../media-preview';
import MediaEditorCanvas from '../media-editor-canvas';
import MediaEditorFineRotation from '../media-editor-fine-rotation';
import MediaEditorCropPanel from '../media-editor-crop-panel';
import MediaEditorImageControls from '../media-editor-image-controls';
import MediaForm from '../media-form';
import MediaEditorPanel, {
	MEDIA_EDITOR_PLUGIN_SCOPE,
	MediaEditorPanelsProvider,
	getPanelSlotName,
	useMediaEditorPanels,
	type MediaEditorPanelFillProps,
} from '../media-editor-panel';
import { getMediaTypeFromMimeType, type MediaType } from '../../utils';
import { MediaEditorStateProvider, useMediaEditor } from '../../state';
import { CROP_CONTROL_ATTR } from '../../hooks/use-crop-gesture-handlers';
import MediaEditorKeyboardShortcutsModal from '../media-editor-keyboard-shortcuts-modal';
import {
	MEDIA_EDITOR_NOTICES_CONTEXT,
	useSaveMediaEditor,
	type MediaEditorSaveResult,
} from './use-save-media-editor';
import { useCropOptions } from './use-crop-options';

export type { MediaEditorSaveResult } from './use-save-media-editor';

// Embed query for the attachment's author and parent post. Shared between
// the `getEntityRecord` read and the matching `invalidateResolution` so the
// two stay in lockstep.
const ATTACHMENT_EMBED_QUERY = { _embed: 'author,wp:attached-to' } as const;

const PLACEMENT_CONTROL_IDLE_MS = 300;

/**
 * The Details panel's id. Every media type has this panel, so the sidebar
 * shows it when the requested panel doesn't exist.
 *
 * The sidebar stores the open panel's id, so adding a panel only needs a new
 * id and a new tab.
 */
const DETAILS_PANEL = 'core/details';

/** Identifier for the crop panel. Images only; other media has nothing to crop. */
const CROP_PANEL = 'core/crop';

/** Crop applies to images only; other media has nothing to crop. */
const CROP_MEDIA_TYPES = [ 'image' ] as const;

// Matches the editor's sidebar in `ComplementaryArea`.
const SIDEBAR_ANIMATION_DURATION = 0.3;

type SidebarTransition = {
	type: 'tween';
	duration: number;
	ease: number[];
};

const sidebarVariants = {
	// `auto` leaves the width to the sidebar's stylesheet.
	open: { width: 'auto' },
	// Takes the transition from `AnimatePresence`'s `custom` prop, so a
	// sidebar that is already closing still gets the current one.
	closed: ( transition: SidebarTransition ) => ( {
		width: 0,
		transition,
	} ),
};

interface MediaEditorTab {
	id: string;
	title: string;
	render: () => ReactElement;
}

export interface MediaEditorFrameProps {
	children: ReactNode;
	/**
	 * Whether the media being edited is an image. The history and transform
	 * clusters render nothing for other media types, so a frame uses this to
	 * decide whether the container it would put them in is worth rendering at
	 * all.
	 */
	isImage: boolean;
	/**
	 * `narrow` below the `small` breakpoint, where the frame's header has no
	 * room for the history cluster beside its other controls. A frame uses
	 * this to place that cluster, not to decide whether it renders —
	 * `HistoryActions` returns nothing on its own when the canvas is off
	 * screen.
	 */
	layout: 'wide' | 'narrow';
	onRequestClose: () => void;
	onKeyDown: ( event: ReactKeyboardEvent< HTMLElement > ) => void;
	shouldCloseOnClickOutside: boolean;
	isSaving: boolean;
	hasChanges: boolean;
	hasMedia: boolean;
}

export interface MediaEditorProps {
	fields?: Field< Media >[];
	form?: Form;
	id: number;
	aspectRatioPresets?: AspectRatioPreset[];
	onClose?: () => void;
	onSaved?: ( result: MediaEditorSaveResult ) => void;
	/** Called with the original's id when the user chooses "Edit original". */
	onEditOriginal?: ( originalId: number ) => void;
	renderFrame: ( props: MediaEditorFrameProps ) => ReactElement;
	noticesClassName?: string;
	noticesPortalElement?: Element | null;
	shouldCloseOnEsc?: boolean;
	/**
	 * The id of the panel to open on, which is also shown as the first tab.
	 * Below `small`, or when no tab has this id, the sidebar opens on
	 * Details.
	 *
	 * @default 'core/details'
	 */
	defaultPanel?: string;
}

interface MediaEditorSidebarProps {
	tabs: MediaEditorTab[];
	/** The open panel's id. Always one of `tabs`. */
	activeTab: string;
	onSelectTab: ( tab: string ) => void;
	/** Freeze the open panel while the edit is saving. */
	disabled?: boolean;
}

function MediaEditorSidebar( {
	tabs,
	activeTab,
	onSelectTab,
	disabled = false,
}: MediaEditorSidebarProps ) {
	return (
		<NavigableRegion
			className="media-editor__sidebar"
			ariaLabel={ __( 'Media settings' ) }
		>
			{ /* No visible heading and no close button: the strip below names
			     the open panel and the header's pressed toggle dismisses it.
			     The heading stays for screen readers, which read neither as
			     this region's title. */ }
			<VisuallyHidden render={ <h2 /> }>
				{ __( 'Media settings' ) }
			</VisuallyHidden>
			<Tabs.Root
				className="media-editor__tabs"
				value={ activeTab }
				onValueChange={ onSelectTab }
			>
				{ /* `Tabs.List` sizes itself to its tabs (`width: fit-content`),
				     so the rule under the strip is drawn by this wrapper
				     instead, which spans the column. */ }
				<div className="media-editor__tablist">
					<Tabs.List variant="minimal">
						{ tabs.map( ( tab ) => (
							<Tabs.Tab
								key={ tab.id }
								value={ tab.id }
								disabled={ disabled }
							>
								{ tab.title }
							</Tabs.Tab>
						) ) }
					</Tabs.List>
				</div>
				{ /* One `Tabs.Panel` per tab: the counts have to match or
				     `Tabs.Root` throws in dev. Only the active one paints
				     anything — the rest render nothing. */ }
				{ tabs.map( ( tab ) => (
					<Tabs.Panel
						key={ tab.id }
						value={ tab.id }
						tabIndex={ -1 }
						className="media-editor__panel"
						// A save reads the session once and then waits, so
						// nothing in the open panel may act on it until it
						// resolves. `inert` holds every panel still, whether
						// or not it honours the `disabled` it is handed.
						inert={ inertValue( disabled ) }
					>
						<Stack direction="column" gap="lg">
							{ tab.render() }
						</Stack>
					</Tabs.Panel>
				) ) }
			</Tabs.Root>
		</NavigableRegion>
	);
}

/**
 * Everything the frame's action clusters need from the editor. Supplied by
 * context rather than by props so the clusters can be module-level components:
 * a component created during a render has a new identity on every pass, which
 * remounts its subtree and drops focus mid-interaction.
 */
interface MediaEditorFrameContextValue {
	isImage: boolean;
	mediaType: MediaType[ 'type' ];
	isSaving: boolean;
	hasMedia: boolean;
	hasChanges: boolean;
	isUndoRedoDisabled: boolean;
	aspectRatioPresets?: AspectRatioPreset[];
	/** `true` above `large`, where the panel docks beside the canvas. */
	isWide: boolean;
	/** The open panel's id, or `null` when none is. */
	activePanel: string | null;
	/**
	 * Opens the sidebar on the last-shown panel, or closes it when one is
	 * already open.
	 */
	onTogglePanel: () => void;
	onCancel: () => void;
	onSave: () => void;
	/**
	 * When `true`, the media has a lineage root to restore to, so the
	 * history menu shows its "Restore original" item.
	 */
	canRestoreOriginal: boolean;
	/**
	 * When `true`, another attachment has replaced the edited one in the
	 * image editor this session (today, only the original), so the menu item is
	 * disabled.
	 */
	isSourceReplaced: boolean;
	/** Whether the frame opens the original itself. */
	opensOriginal: boolean;
	/**
	 * Load the lineage root into the image editor, or hand it to the
	 * frame.
	 */
	onRestoreOriginal: () => void;
}

const MediaEditorFrameContext =
	createContext< MediaEditorFrameContextValue | null >( null );

/**
 * Hook to access the media editor's frame context.
 *
 * Must be used within a MediaEditor component.
 *
 * @return MediaEditorFrameContextValue the action clusters render from.
 */
function useMediaEditorFrameContext(): MediaEditorFrameContextValue {
	const context = useContext( MediaEditorFrameContext );
	if ( ! context ) {
		throw new Error(
			'useMediaEditorFrameContext must be used within MediaEditor'
		);
	}
	return context;
}

/**
 * Core's Crop panel, built on what a plugin's panel gets, so the editor
 * itself proves the panel context is enough to build a panel with.
 *
 * @param props
 * @param props.disabled
 */
function CropPanelContent( { disabled }: MediaEditorPanelFillProps ) {
	const { aspectRatioValue, setAspectRatioValue, aspectRatioOptions } =
		useMediaEditorPanelContext();
	return (
		<MediaEditorCropPanel
			aspectRatioValue={ aspectRatioValue }
			onAspectRatioChange={ setAspectRatioValue }
			aspectRatioOptions={ aspectRatioOptions }
			disabled={ disabled }
		/>
	);
}

export interface HeaderActionsProps {
	/**
	 * Whether to include a Close button. Frames with a dismissal affordance of
	 * their own — a route's breadcrumbs, say — leave it out.
	 *
	 * @default false
	 */
	showCloseButton?: boolean;
}

function PanelToggle() {
	const { isWide, activePanel, onTogglePanel } = useMediaEditorFrameContext();
	const isPanelOpen = !! activePanel;
	// The sidebar holds more than one panel, so this opens and closes the
	// sidebar rather than naming a panel: reopening returns to whichever tab
	// was last showing, and the tab strip inside switches between them.
	return (
		<Button
			size="compact"
			icon={ drawerRight }
			label={ __( 'Media settings' ) }
			isPressed={ isPanelOpen }
			// Only a docked column really expands beside the canvas; below
			// that the panel replaces the view, which the pressed state
			// already describes.
			aria-expanded={ isWide ? isPanelOpen : undefined }
			onClick={ onTogglePanel }
		/>
	);
}

function getActionLabel( action: Action< Media >, items: Media[] ) {
	return typeof action.label === 'string'
		? action.label
		: action.label( items );
}

interface MediaActionModalProps {
	action: ActionModal< Media >;
	items: Media[];
	closeModal: () => void;
}

// A copy of the `ActionModal` in `@wordpress/dataviews`, which isn't
// exported. It could be replaced if dataviews exports it.
function MediaActionModal( {
	action,
	items,
	closeModal,
}: MediaActionModalProps ) {
	const header =
		typeof action.modalHeader === 'function'
			? action.modalHeader( items )
			: action.modalHeader;
	return (
		<Modal
			title={ header || getActionLabel( action, items ) }
			__experimentalHideHeader={ !! action.hideModalHeader }
			onRequestClose={ closeModal }
			focusOnMount={ action.modalFocusOnMount ?? true }
			size={ action.modalSize || 'medium' }
		>
			<action.RenderModal items={ items } closeModal={ closeModal } />
		</Modal>
	);
}

export interface MoreMenuProps {
	/**
	 * Actions for the attachment, such as those from the entity actions API.
	 * Only the ones whose `isEligible` passes for `item` are shown.
	 */
	actions?: Action< Media >[];
	/**
	 * The attachment the actions apply to, with anything their `isEligible`
	 * checks need, such as `permissions`. Without it no actions are shown.
	 */
	item?: Media;
}

function MoreMenu( { actions = [], item }: MoreMenuProps ) {
	const { isImage, isSaving } = useMediaEditorFrameContext();
	const registry = useRegistry();
	const [ isShortcutsModalOpen, setIsShortcutsModalOpen ] = useState( false );
	const [ activeModalAction, setActiveModalAction ] =
		useState< ActionModal< Media > | null >( null );

	const items = item ? [ item ] : [];
	const eligibleActions = useMemo(
		() =>
			item
				? actions.filter(
						( action ) =>
							! action.isEligible || action.isEligible( item )
					)
				: [],
		[ actions, item ]
	);

	if ( ! isImage && ! eligibleActions.length ) {
		return null;
	}
	return (
		<>
			<DropdownMenu
				icon={ moreVertical }
				label={ __( 'More options' ) }
				toggleProps={ { size: 'compact' } }
			>
				{ ( { onClose: closeMenu } ) => (
					<>
						{ isImage && (
							<MenuGroup>
								<MenuItem
									icon={ keyboard }
									iconPosition="left"
									onClick={ () => {
										setIsShortcutsModalOpen( true );
										closeMenu();
									} }
								>
									{ __( 'Keyboard shortcuts' ) }
								</MenuItem>
							</MenuGroup>
						) }
						{ !! eligibleActions.length && (
							<MenuGroup>
								{ eligibleActions.map( ( action ) => {
									const label = getActionLabel(
										action,
										items
									);
									return (
										<MenuItem
											key={ action.id }
											disabled={
												isSaving || action.disabled
											}
											onClick={ () => {
												closeMenu();
												if ( 'RenderModal' in action ) {
													setActiveModalAction(
														action
													);
													return;
												}
												action.callback( items, {
													registry,
												} );
											} }
										>
											{ 'RenderModal' in action
												? sprintf(
														/* translators: %s: Action label. Use the ellipsis and spacing appropriate for your language. */
														_x(
															'%s…',
															'menu item requiring further input'
														),
														label
													)
												: label }
										</MenuItem>
									);
								} ) }
							</MenuGroup>
						) }
					</>
				) }
			</DropdownMenu>
			{ isShortcutsModalOpen && (
				<MediaEditorKeyboardShortcutsModal
					onClose={ () => setIsShortcutsModalOpen( false ) }
				/>
			) }
			{ activeModalAction && (
				<MediaActionModal
					action={ activeModalAction }
					items={ items }
					closeModal={ () => setActiveModalAction( null ) }
				/>
			) }
		</>
	);
}

function HeaderActions( { showCloseButton = false }: HeaderActionsProps ) {
	const { isSaving, onCancel } = useMediaEditorFrameContext();
	return (
		<Stack
			className="media-editor__header-actions"
			justify="flex-end"
			align="center"
			gap="sm"
		>
			<PanelToggle />
			<MoreMenu />
			{ showCloseButton && (
				<Button
					size="compact"
					icon={ close }
					label={ __( 'Close' ) }
					onClick={ onCancel }
					disabled={ isSaving }
					accessibleWhenDisabled
				/>
			) }
		</Stack>
	);
}

function HistoryActions() {
	const {
		isImage,
		isSaving,
		isUndoRedoDisabled,
		isWide,
		activePanel,
		canRestoreOriginal,
		isSourceReplaced,
		opensOriginal,
		onRestoreOriginal,
	} = useMediaEditorFrameContext();
	const {
		reset,
		isDirty,
		hasUndo,
		hasRedo,
		undo: undoCrop,
		redo: redoCrop,
	} = useMediaEditor();
	// Reset, undo and redo act on the image edits, so they only appear where
	// the canvas does. Non-image media has no edit history at all; below the dock
	// breakpoint an open panel replaces the canvas, and leaving these behind
	// would put an enabled, destructive Reset next to metadata fields it does
	// not touch — clicking it would discard a crop the user cannot see.
	// (Metadata edits have no undo of their own; a history spanning both is a
	// larger change than hiding these.) Checked after the hooks above so the
	// hook order stays stable across renders.
	if ( ! isImage || ( ! isWide && !! activePanel ) ) {
		return null;
	}
	const handleUndo = () => {
		if ( isUndoRedoDisabled ) {
			return;
		}
		undoCrop();
	};
	const handleRedo = () => {
		if ( isUndoRedoDisabled ) {
			return;
		}
		redoCrop();
	};
	const handleReset = () => {
		if ( isUndoRedoDisabled ) {
			return;
		}
		reset();
	};
	return (
		<Stack
			className="media-editor__history-actions"
			align="center"
			gap="sm"
		>
			<Button
				size="compact"
				icon={ undo }
				label={ __( 'Undo' ) }
				showTooltip
				shortcut={ displayShortcut.primary( 'z' ) }
				disabled={ isUndoRedoDisabled || ! hasUndo }
				accessibleWhenDisabled
				onClick={ handleUndo }
			/>
			<Button
				size="compact"
				icon={ redo }
				label={ __( 'Redo' ) }
				showTooltip
				shortcut={
					isAppleOS()
						? displayShortcut.primaryShift( 'z' )
						: displayShortcut.primary( 'y' )
				}
				disabled={ isUndoRedoDisabled || ! hasRedo }
				accessibleWhenDisabled
				onClick={ handleRedo }
			/>
			<DropdownMenu
				icon={ backup }
				label={ __( 'History' ) }
				popoverProps={ { placement: 'top-start' } }
				toggleProps={ {
					size: 'compact',
					disabled:
						isUndoRedoDisabled ||
						( ! isDirty && ! canRestoreOriginal ),
					accessibleWhenDisabled: true,
				} }
			>
				{ ( { onClose: closeMenu } ) => (
					<>
						<MenuGroup>
							<MenuItem
								disabled={ isUndoRedoDisabled || ! isDirty }
								onClick={ () => {
									handleReset();
									closeMenu();
								} }
							>
								{ __( 'Reset image edits' ) }
							</MenuItem>
						</MenuGroup>
						{ canRestoreOriginal && (
							<MenuGroup>
								<MenuItem
									disabled={ isSourceReplaced || isSaving }
									info={ __( 'Discards unsaved changes.' ) }
									onClick={ () => {
										onRestoreOriginal();
										closeMenu();
									} }
								>
									{ opensOriginal
										? __( 'Edit original' )
										: __( 'Restore original' ) }
								</MenuItem>
							</MenuGroup>
						) }
					</>
				) }
			</DropdownMenu>
		</Stack>
	);
}

export interface SaveActionsProps {
	/**
	 * Button height. Footers take the 40px default; frames placing these in a
	 * page header pass `compact` to match the header's other controls.
	 *
	 * @default 'default'
	 */
	size?: 'default' | 'compact';
}

function SaveActions( { size = 'default' }: SaveActionsProps ) {
	const { isSaving, hasMedia, hasChanges, onCancel, onSave } =
		useMediaEditorFrameContext();
	const saveDisabled = isSaving || ! hasMedia || ! hasChanges;
	return (
		<Stack
			className="media-editor__save-actions"
			justify="flex-end"
			align="center"
			gap="sm"
		>
			<Button
				__next40pxDefaultSize
				size={ size }
				variant="tertiary"
				onClick={ onCancel }
				disabled={ isSaving }
				accessibleWhenDisabled
			>
				{ __( 'Cancel' ) }
			</Button>
			<Button
				__next40pxDefaultSize
				size={ size }
				variant="primary"
				onClick={ onSave }
				isBusy={ isSaving }
				disabled={ saveDisabled }
				accessibleWhenDisabled
			>
				{ __( 'Save' ) }
			</Button>
		</Stack>
	);
}

function MediaEditorContent( {
	fields = [],
	form,
	id,
	aspectRatioPresets,
	onClose,
	onSaved,
	onEditOriginal,
	renderFrame,
	noticesClassName = 'media-editor__snackbar',
	noticesPortalElement,
	shouldCloseOnEsc = false,
	defaultPanel = DETAILS_PANEL,
}: MediaEditorProps ) {
	const session = useMediaEditor();
	// Width decides whether the settings panel docks beside the canvas or
	// takes the whole body. It docks from `small` (600px): the modal is the
	// viewport less a 16px margin either side, so a 320px panel and the
	// canvas column's 2 x 24px gutters still leave the canvas ~200px there
	// and ~380px by 782px. Tight, but a full-screen panel would have hidden
	// the image altogether — you could not crop and preview at once.
	//
	// The same line moves the transform controls: docked, the Crop panel
	// carries them; below it they fall back to a row under the canvas.
	//
	// The choice is not carried across openings: the modal is transient, and
	// re-opening with the panel hidden on a wide screen is how #81487 read to
	// people in the first place. Within one opening it does hold — see
	// `chosenPanel` below.
	const isWide = useViewportMatch( 'small' );
	// Below `small` the open panel replaces the canvas instead of sitting
	// beside it, so there is nothing to animate.
	const disableSidebarMotion = useReducedMotion() || ! isWide;
	const sidebarTransition: SidebarTransition = {
		type: 'tween',
		duration: disableSidebarMotion ? 0 : SIDEBAR_ANIMATION_DURATION,
		ease: [ 0.6, 0, 0.4, 1 ],
	};
	// Width picks the starting panel, but only until the user opens or closes
	// it. After that their choice holds for the rest of the session: closing
	// the panel and then resizing — or crossing the breakpoint by rotating a
	// tablet — should not reopen something they just dismissed. `undefined`
	// until then, otherwise `null` for closed or the open panel's id.
	const [ chosenPanel, setChosenPanel ] = useState< string | null >();
	// The tab the user picked, `null` until they pick one. Tracked separately
	// from `chosenPanel` because the two answer different questions: whether
	// the panel should be open, and which tab it should show.
	const [ chosenTab, setChosenTab ] = useState< string | null >( null );
	// Below `small` a frame's header cannot fit the history cluster alongside
	// its own controls, so it moves that cluster elsewhere. The same width
	// undocks the panel, so this is `isWide` rather than a second query.
	const layout: 'wide' | 'narrow' = isWide ? 'wide' : 'narrow';
	const sourceMedia = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecord(
				'postType',
				'attachment',
				id
			) as Media,
		[ id ]
	);

	const { clearEntityRecordEdits, editEntityRecord, invalidateResolution } =
		useDispatch( coreStore );
	const { createErrorNotice, removeAllNotices } = useDispatch( noticesStore );
	// `PluginArea` drops a plugin whose render callback throws; say so where
	// the editor's other notices appear, as the post editor does.
	const handlePluginError = useCallback(
		( name: string ) => {
			createErrorNotice(
				sprintf(
					/* translators: %s: plugin name */
					__(
						'The "%s" plugin has encountered an error and cannot be rendered.'
					),
					name
				),
				{ type: 'snackbar', context: MEDIA_EDITOR_NOTICES_CONTEXT }
			);
		},
		[ createErrorNotice ]
	);

	const [ isDiscardDialogOpen, setIsDiscardDialogOpen ] = useState( false );
	const [ isPlacementActive, setIsPlacementActive ] = useState( false );
	const [ isCanvasGestureActive, setIsCanvasGestureActive ] =
		useState( false );
	// Whether another attachment has replaced `id` in the image editor this
	// session (today, the original via "Restore original image"). Stays a
	// distinct flag (not derived from the image editor) so a bare replacement
	// counts as a change even though swapping the source resets the
	// image editor's own dirty baseline.
	const [ isSourceReplaced, setIsSourceReplaced ] = useState( false );
	const placementControlTimerRef = useRef<
		ReturnType< typeof setTimeout > | undefined
	>( undefined );

	const signalPlacementControlInteraction = useCallback( () => {
		setIsPlacementActive( true );
		clearTimeout( placementControlTimerRef.current );
		placementControlTimerRef.current = setTimeout( () => {
			setIsPlacementActive( false );
		}, PLACEMENT_CONTROL_IDLE_MS );
	}, [] );
	const handleCanvasGestureStart = useCallback( () => {
		setIsCanvasGestureActive( true );
	}, [] );
	const handleCanvasGestureEnd = useCallback( () => {
		setIsCanvasGestureActive( false );
	}, [] );
	const isCropInteractionActive = isPlacementActive || isCanvasGestureActive;

	useEffect( () => {
		return () => {
			clearTimeout( placementControlTimerRef.current );
		};
	}, [] );

	// Restore-original: the edit root the edited attachment descends from,
	// exposed by the server as the root-level `edit_root` id on the
	// attachment (edit context, embeddable via the `wp:edit-root` link).
	// Fetch the original's record for the URL and natural dimensions the
	// image editor needs to seed itself.
	const originalId: number | undefined = sourceMedia?.edit_root;
	const originalRecord = useSelect(
		( select ) =>
			originalId
				? ( select( coreStore ).getEntityRecord(
						'postType',
						'attachment',
						originalId
					) as Media | undefined )
				: undefined,
		[ originalId ]
	);
	const originalWidth = Number( originalRecord?.media_details?.width );
	const originalHeight = Number( originalRecord?.media_details?.height );
	const originalUrl = originalRecord?.source_url;
	const originalSource =
		originalId &&
		originalRecord &&
		typeof originalUrl === 'string' &&
		originalUrl.length > 0 &&
		Number.isFinite( originalWidth ) &&
		originalWidth > 0 &&
		Number.isFinite( originalHeight ) &&
		originalHeight > 0
			? {
					id: originalId,
					url: originalUrl,
					media: originalRecord,
				}
			: undefined;
	const canRestoreOriginal = !! originalSource;
	const replacementSource =
		isSourceReplaced && originalSource
			? {
					id: originalSource.id,
					url: originalSource.url,
					media: originalSource.media,
				}
			: undefined;
	// Details and pending edits follow the attachment shown on the canvas.
	// Keep `sourceMedia` separate for the snackbar's previous attachment.
	const activeId = replacementSource?.id ?? id;
	const { media, hasEdits } = useSelect(
		( select ) => {
			const {
				getEditedEntityRecord,
				getEntityRecord,
				hasEditsForEntityRecord,
			} = select( coreStore );
			// Fetch embedded author and attached-post data for Details.
			getEntityRecord(
				'postType',
				'attachment',
				activeId,
				ATTACHMENT_EMBED_QUERY
			);
			return {
				media: getEditedEntityRecord(
					'postType',
					'attachment',
					activeId
				) as Media,
				hasEdits: hasEditsForEntityRecord(
					'postType',
					'attachment',
					activeId
				),
			};
		},
		[ activeId ]
	);
	// Refresh embedded data on opening or switching to the original.
	useEffect( () => {
		invalidateResolution( 'getEntityRecord', [
			'postType',
			'attachment',
			activeId,
			ATTACHMENT_EMBED_QUERY,
		] );
	}, [ activeId, invalidateResolution ] );
	const handleRestoreOriginal = useCallback( () => {
		// Restoring discards every pending edit, as the menu item says, so
		// nothing staged against the attachment being replaced reaches a save.
		clearEntityRecordEdits( 'postType', 'attachment', id );
		if ( onEditOriginal && originalId ) {
			onEditOriginal( originalId );
			return;
		}
		setIsSourceReplaced( true );
	}, [ clearEntityRecordEdits, id, onEditOriginal, originalId ] );

	// A bare replacement has no image editor change, so OR the flag in explicitly.
	// Named edits (`session.edits`) are session state that nothing saves, so
	// `hasOutputEdits` leaves them out: counting them would enable Save for a
	// change the save then drops.
	const hasChanges = session.hasOutputEdits || hasEdits || isSourceReplaced;

	const mediaType = getMediaTypeFromMimeType( media?.mime_type ).type;
	const isImage = !! media && mediaType === 'image';

	// Below `small` the panel covers the canvas, so open on Details rather
	// than a panel that needs the canvas in view. If no tab matches
	// `defaultPanel`, the sidebar shows Details (see `activeTab` below).
	const currentTab = chosenTab ?? ( isWide ? defaultPanel : DETAILS_PANEL );
	// `null` when nothing is open, otherwise the open panel's id. Until the
	// user opens or closes the panel, follow the breakpoint: dragging a window
	// narrow hands the canvas the full width instead of leaving a panel
	// wedged beside it.
	let activePanel = chosenPanel;
	if ( activePanel === undefined ) {
		activePanel = isWide ? currentTab : null;
	}
	// Switching tabs says nothing about whether the panel should be open, so
	// it leaves `chosenPanel` unset: picking Details on a wide screen and then
	// dragging the window narrow should still hand the canvas the full width.
	const selectPanel = useCallback( ( panel: string ) => {
		setChosenTab( panel );
		setChosenPanel( ( chosen ) =>
			chosen === undefined ? chosen : panel
		);
	}, [] );
	const togglePanel = useCallback( () => {
		setChosenPanel( activePanel ? null : currentTab );
	}, [ activePanel, currentTab ] );
	const { isSaving, save: saveMediaEditor } = useSaveMediaEditor( {
		session,
		id,
		isImage,
		media: sourceMedia,
		onSaved,
		replacementSource,
	} );

	const handleChange = ( updates: Partial< Media > ) => {
		// A save reads the pending edits once and then waits. An edit
		// arriving after that read misses the request, and a crop save
		// then clears the edits for this id, so it would be lost rather
		// than merely late. It would also land on the attachment being
		// replaced, not the new one the modal moves to.
		if ( isSaving ) {
			return;
		}
		editEntityRecord( 'postType', 'attachment', activeId, updates );
	};

	const discardAndClose = () => {
		removeAllNotices( 'snackbar', MEDIA_EDITOR_NOTICES_CONTEXT );
		clearEntityRecordEdits( 'postType', 'attachment', activeId );
		setIsSourceReplaced( false );
		onClose?.();
	};

	const handleRequestClose = () => {
		if ( isSaving ) {
			return;
		}
		if ( hasChanges ) {
			setIsDiscardDialogOpen( true );
			return;
		}
		discardAndClose();
	};

	const handleKeyDown = withIgnoreIMEEvents(
		( event: ReactKeyboardEvent< HTMLElement > ) => {
			const isUndoShortcut = isKeyboardEvent.primary( event, 'z' );
			const isRedoShortcut =
				isKeyboardEvent.primaryShift( event, 'z' ) ||
				( ! isAppleOS() && isKeyboardEvent.primary( event, 'y' ) );
			if ( ( isUndoShortcut || isRedoShortcut ) && isImage ) {
				const target = event.target as HTMLElement;
				const isMetadataField =
					( target.tagName === 'INPUT' ||
						target.tagName === 'TEXTAREA' ||
						target.isContentEditable ) &&
					! target.closest( `[${ CROP_CONTROL_ATTR }]` );
				if ( ! isMetadataField ) {
					event.preventDefault();
					if ( isCropInteractionActive || isSaving ) {
						return;
					}
					if ( isRedoShortcut ) {
						session.redo();
					} else {
						session.undo();
					}
				}
			}

			if ( shouldCloseOnEsc ) {
				if ( event.code !== 'Escape' && event.key !== 'Escape' ) {
					return;
				}
				if ( isSaving ) {
					event.preventDefault();
					return;
				}
				if ( hasChanges ) {
					event.preventDefault();
					setIsDiscardDialogOpen( true );
				}
			}
		}
	);

	const snackbar = (
		<SnackbarNotices
			className={ noticesClassName }
			context={ MEDIA_EDITOR_NOTICES_CONTEXT }
		/>
	);

	// Below `small` the panel is full screen, so an open one replaces the
	// canvas and these never share the screen with the Crop panel's copies:
	// this row is what reaches rotate/flip/zoom while the panel is closed,
	// with aspect ratio joining them as a dropdown. From `small` up the Crop
	// panel docks beside the canvas and carries them instead.
	const imageControls =
		isImage && ! isWide ? (
			<MediaEditorImageControls
				showAspectRatioControl
				aspectRatioPresets={ aspectRatioPresets }
				disabled={ isSaving }
			/>
		) : null;

	// The mounted panels that apply to this media, in panel order.
	const { panels, contextValue: panelsContextValue } = useMediaEditorPanels();
	const availableTabs: MediaEditorTab[] = panels
		.filter(
			( panel ) =>
				! panel.mediaTypes || panel.mediaTypes.includes( mediaType )
		)
		.map( ( panel ) => ( {
			id: panel.name,
			title: panel.title,
			render: () => (
				<Slot
					bubblesVirtually
					name={ getPanelSlotName( panel.name ) }
					fillProps={ { disabled: isSaving } }
				/>
			),
		} ) );
	// Put the default panel first and keep the others in order.
	const defaultTab = availableTabs.find( ( tab ) => tab.id === defaultPanel );
	const tabs = defaultTab
		? [
				defaultTab,
				...availableTabs.filter( ( tab ) => tab !== defaultTab ),
			]
		: availableTabs;

	const ruler = isImage ? (
		<MediaEditorFineRotation
			onPlacementControlInteraction={ signalPlacementControlInteraction }
			disabled={ isSaving }
		/>
	) : null;

	const children = (
		<>
			<div className="media-editor">
				{ ! media ? (
					<div className="media-editor__loading">
						<WCSpinner />
					</div>
				) : (
					<div
						className={ clsx( 'media-editor__body', {
							'has-panel-open': !! activePanel,
						} ) }
					>
						<NavigableRegion
							className="media-editor__content"
							ariaLabel={
								isImage
									? __( 'Image editor' )
									: __( 'Media preview' )
							}
						>
							<div className="media-editor__canvas-area">
								{ isImage ? (
									<MediaEditorCanvas
										isPlacementActive={ isPlacementActive }
										onGestureStart={
											handleCanvasGestureStart
										}
										onGestureEnd={ handleCanvasGestureEnd }
										disabled={ isSaving }
									/>
								) : (
									<MediaPreview />
								) }
							</div>
							{ isImage && (
								<div className="media-editor__canvas-toolbar">
									{ ruler }
									{ imageControls }
								</div>
							) }
						</NavigableRegion>
						<AnimatePresence
							initial={ false }
							custom={ sidebarTransition }
						>
							{ !! activePanel && (
								<motion.div
									className="media-editor__sidebar-container"
									variants={ sidebarVariants }
									initial="closed"
									animate="open"
									exit="closed"
									transition={ sidebarTransition }
								>
									{ /* Panels announce their tabs after the
									     first render. Waiting for them outside
									     this container would slide it in on
									     every open. */ }
									{ tabs.length > 0 && (
										<MediaEditorSidebar
											tabs={ tabs }
											// Swapping the edited media can drop the
											// Crop tab out from under an open panel —
											// saving a crop moves the editor to a new
											// id, which may resolve as non-image.
											// Fall back rather than hand `Tabs.Root`
											// a value no tab matches.
											activeTab={
												tabs.some(
													( tab ) =>
														tab.id === activePanel
												)
													? activePanel
													: DETAILS_PANEL
											}
											onSelectTab={ selectPanel }
											disabled={ isSaving }
										/>
									) }
								</motion.div>
							) }
						</AnimatePresence>
					</div>
				) }
			</div>
			<ConfirmDialog
				isOpen={ isDiscardDialogOpen }
				confirmButtonText={ __( 'Discard' ) }
				cancelButtonText={ __( 'Keep editing' ) }
				onCancel={ () => setIsDiscardDialogOpen( false ) }
				onConfirm={ () => {
					setIsDiscardDialogOpen( false );
					discardAndClose();
				} }
			>
				{ __(
					'Are you sure you want to discard your unsaved changes?'
				) }
			</ConfirmDialog>
			{ noticesPortalElement
				? createPortal( snackbar, noticesPortalElement )
				: snackbar }
		</>
	);

	// Rebuilt each render, like the elements it replaces: consumers re-render
	// as they always did, but the cluster component types stay stable.
	const contextValue: MediaEditorFrameContextValue = {
		isImage,
		mediaType,
		isSaving,
		hasMedia: !! media,
		hasChanges,
		// Saving freezes the whole edit surface: `save()` reads the
		// modifiers once and then awaits, so anything changed after that
		// would be silently dropped when the save resolves.
		isUndoRedoDisabled: isCropInteractionActive || isSaving,
		aspectRatioPresets,
		isWide,
		activePanel,
		onTogglePanel: togglePanel,
		onCancel: handleRequestClose,
		onSave: saveMediaEditor,
		canRestoreOriginal,
		isSourceReplaced,
		opensOriginal: !! onEditOriginal,
		onRestoreOriginal: handleRestoreOriginal,
	};

	return (
		<MediaEditorFrameContext.Provider value={ contextValue }>
			{ renderFrame( {
				children: (
					<MediaEditorProvider
						value={ media ?? undefined }
						onChange={ handleChange }
						settings={ {
							// Disable the fields while saving, so the guard in
							// `handleChange` is not silently swallowing typing.
							// `readOnly` would swap the field's layout mid-save;
							// disabled keeps it in place and greys it out.
							fields: isSaving
								? fields.map( ( field ) => ( {
										...field,
										isDisabled: true,
									} ) )
								: fields,
							form,
						} }
					>
						<SlotFillProvider>
							<MediaEditorPanelsProvider
								value={ panelsContextValue }
							>
								{ /* Core's panels and plugins' panels arrive the same
								     way: components that announce a tab and fill it.
								     `PluginArea` mounts `registerPlugin` callbacks for
								     this scope here, inside the session provider, so
								     plugin panels can call
								     `useMediaEditorPanelContext()`. A panel's content
								     renders in the panel's own React tree and is
								     portaled into its tab, so a plugin's providers and
								     error boundary reach it. `MediaEditorProvider` sits
								     above the panels so Core's Details form finds
								     its context there too. */ }
								<MediaEditorPanel
									name={ CROP_PANEL }
									title={ __( 'Crop' ) }
									order={ 10 }
									mediaTypes={ CROP_MEDIA_TYPES }
								>
									{ ( { disabled } ) => (
										<CropPanelContent
											disabled={ disabled }
										/>
									) }
								</MediaEditorPanel>
								<MediaEditorPanel
									name={ DETAILS_PANEL }
									title={ __( 'Details' ) }
									order={ 20 }
								>
									<MediaForm />
								</MediaEditorPanel>
								<PluginArea
									scope={ MEDIA_EDITOR_PLUGIN_SCOPE }
									onError={ handlePluginError }
								/>
								{ children }
							</MediaEditorPanelsProvider>
						</SlotFillProvider>
					</MediaEditorProvider>
				),
				isImage,
				layout,
				onRequestClose: handleRequestClose,
				onKeyDown: handleKeyDown,
				shouldCloseOnClickOutside: ! hasChanges && ! isSaving,
				isSaving,
				hasChanges,
				hasMedia: !! media,
			} ) }
		</MediaEditorFrameContext.Provider>
	);
}

export function MediaEditor( props: MediaEditorProps ) {
	return (
		<MediaEditorStateProvider key={ props.id }>
			<MediaEditorContent { ...props } />
		</MediaEditorStateProvider>
	);
}

// Attached to `MediaEditor` so frames import and arrange them, the way
// `DataViewsPicker` exposes its own sub-components. They read what they need
// from context, so a frame only chooses where they go and how they look.
MediaEditor.HeaderActions = HeaderActions;
MediaEditor.PanelToggle = PanelToggle;
MediaEditor.MoreMenu = MoreMenu;
MediaEditor.HistoryActions = HistoryActions;
MediaEditor.SaveActions = SaveActions;

/**
 * What a sidebar panel may read and do. The session has far more, the
 * image editor controller with its state shape, gestures and image loading, and
 * public means frozen: adding to this later costs nothing, removing from
 * the session would need a deprecation cycle.
 */
export interface MediaEditorPanelContextValue {
	/** `image`, `video`, `audio` or `application`. */
	mediaType: MediaType[ 'type' ];
	isImage: boolean;
	/** `true` while a save runs. */
	isSaving: boolean;
	/** Whether there is anything to save. */
	hasChanges: boolean;
	/** The selected aspect-ratio preset's key. */
	aspectRatioValue: string;
	/** Free and Original, then the host's presets or the defaults. */
	aspectRatioOptions: AspectRatioPreset[];
	setAspectRatioValue: ( presetKey: string ) => void;
	/** A quarter turn: `1` clockwise, `-1` anticlockwise. */
	rotate: ( direction: 1 | -1 ) => void;
	flipHorizontal: () => void;
	flipVertical: () => void;
}

/**
 * The editor as a sidebar panel sees it. A panel reads state and drives the
 * session through this rather than through the session itself.
 *
 * Must be used within `MediaEditor`.
 *
 * @return What the panel may read and do.
 */
export function useMediaEditorPanelContext(): MediaEditorPanelContextValue {
	const { mediaType, isImage, isSaving, hasChanges, aspectRatioPresets } =
		useMediaEditorFrameContext();
	const { imageEditor } = useMediaEditor();
	const { aspectRatioValue, setAspectRatioValue, aspectRatioOptions } =
		useCropOptions( { aspectRatioPresets } );
	const { snapRotate90, toggleFlip } = imageEditor;
	// A save reads the edit once and then waits, and a change made meanwhile
	// is dropped when it succeeds. `inert` does not reach a panel's popover
	// or a callback it kept from before the save, so the setters check the
	// latest value when they run.
	const isSavingRef = useRef( isSaving );
	useLayoutEffect( () => {
		isSavingRef.current = isSaving;
	}, [ isSaving ] );
	return useMemo( () => {
		function unlessSaving< Args extends unknown[] >(
			setter: ( ...args: Args ) => void
		) {
			return ( ...args: Args ) => {
				if ( ! isSavingRef.current ) {
					setter( ...args );
				}
			};
		}
		return {
			mediaType,
			isImage,
			isSaving,
			hasChanges,
			aspectRatioValue,
			aspectRatioOptions,
			setAspectRatioValue: unlessSaving( setAspectRatioValue ),
			rotate: unlessSaving( snapRotate90 ),
			flipHorizontal: unlessSaving( () => toggleFlip( 'horizontal' ) ),
			flipVertical: unlessSaving( () => toggleFlip( 'vertical' ) ),
		};
	}, [
		mediaType,
		isImage,
		isSaving,
		hasChanges,
		aspectRatioValue,
		aspectRatioOptions,
		setAspectRatioValue,
		snapRotate90,
		toggleFlip,
	] );
}

export default MediaEditor;
