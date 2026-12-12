import clsx from 'clsx';
import { NavigableRegion, getAdminThemeColors } from '@wordpress/admin-ui';
import {
	AutosaveMonitor,
	LocalAutosaveMonitor,
	UnsavedChangesWarning,
	ErrorBoundary,
	PostLockedModal,
	store as editorStore,
	privateApis as editorPrivateApis,
} from '@wordpress/editor';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getLayoutStyles } from '@wordpress/global-styles-engine';
import { PluginArea } from '@wordpress/plugins';
import { __, sprintf } from '@wordpress/i18n';
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { chevronDown, chevronUp } from '@wordpress/icons';
import { SnackbarNotices, store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { privateApis as commandsPrivateApis } from '@wordpress/commands';
import { addQueryArgs } from '@wordpress/url';
import { decodeEntities } from '@wordpress/html-entities';
import { store as coreStore } from '@wordpress/core-data';
import {
	Icon as WCIcon,
	SlotFillProvider,
	__unstableUseNavigateRegions as useNavigateRegions,
	privateApis as componentsPrivateApis,
} from '@wordpress/components';
import {
	useMediaQuery,
	useMergeRefs,
	useRefEffect,
	useViewportMatch,
} from '@wordpress/compose';
import { ThemeProvider } from '@wordpress/theme';
import { Tooltip, VisuallyHidden } from '@wordpress/ui';
import BackButton from '../back-button';
import EditorInitialization from '../editor-initialization';
import EditPostKeyboardShortcuts from '../keyboard-shortcuts';
import InitPatternModal from '../init-pattern-modal';
import BrowserURL from '../browser-url';
import MetaBoxes from '../meta-boxes';
import PostEditorMoreMenu from '../more-menu';
import WelcomeGuide from '../welcome-guide';
import { store as editPostStore } from '../../store';
import { unlock } from '../../lock-unlock';
import useEditPostCommands from '../../commands/use-commands';
import useNavigateToEntityRecord from '../../hooks/use-navigate-to-entity-record';
import { useMetaBoxInitialization } from '../meta-boxes/use-meta-box-initialization';
import type {
	ActionItem,
	DragGestureState,
	EditPostSettings,
	HeightConstraints,
	LayoutProps,
	NavigationState,
} from './types';

const { useCommandContext } = unlock( commandsPrivateApis );
const { useDrag } = unlock( componentsPrivateApis );
const { Editor, FullscreenMode, UploadProgressSnackbar } =
	unlock( editorPrivateApis );
const DESIGN_POST_TYPES = [
	'wp_template',
	'wp_template_part',
	'wp_block',
	'wp_navigation',
];

function useEditorStyles( settings: EditPostSettings ) {
	const { hasThemeStyleSupport } = useSelect( ( select ) => {
		return {
			hasThemeStyleSupport:
				select( editPostStore ).isFeatureActive( 'themeStyles' ),
		};
	}, [] );

	// Compute the default styles.
	return useMemo( () => {
		const presetStyles =
			settings.styles?.filter(
				( style ) =>
					style.__unstableType && style.__unstableType !== 'theme'
			) ?? [];

		const defaultEditorStyles = [
			...( settings?.defaultEditorStyles ?? [] ),
			...presetStyles,
		];

		// Has theme styles if the theme supports them and if some styles were not preset styles (in which case they're theme styles).
		const hasThemeStyles =
			hasThemeStyleSupport &&
			presetStyles.length !== ( settings.styles?.length ?? 0 );

		// If theme styles are not present or displayed, ensure that
		// base layout styles are still present in the editor.
		if ( ! settings.disableLayoutStyles && ! hasThemeStyles ) {
			defaultEditorStyles.push( {
				css: getLayoutStyles( {
					style: {},
					selector: 'body',
					hasBlockGapSupport: false,
					hasFallbackGapSupport: true,
					fallbackGapValue: '0.5em',
				} ),
			} );
		}

		return hasThemeStyles ? ( settings.styles ?? [] ) : defaultEditorStyles;
	}, [
		settings.defaultEditorStyles,
		settings.disableLayoutStyles,
		settings.styles,
		hasThemeStyleSupport,
	] );
}

// Opened with no saved height. A percentage resolves against the content
// area before the resize observer has measured it.
const DEFAULT_PINNED_HEIGHT = '50%';
// A saved height is capped on load so the pane cannot cover the canvas.
// Dragging within the session is not capped.
const MAX_RESTORED_HEIGHT = '80%';

function useMetaBoxesMainState() {
	return useSelect( ( select ) => {
		const { get } = select( preferencesStore );
		const { isMetaBoxLocationVisible } = select( editPostStore );
		const openHeight = get( 'core/edit-post', 'metaBoxesMainOpenHeight' );
		return {
			isOpen: !! get( 'core/edit-post', 'metaBoxesMainIsOpen' ),
			openHeight,
			// Users who already saved a pane height stay pinned without a
			// stored flag.
			isPinned:
				get( 'core/edit-post', 'metaBoxesMainIsPinned' ) ??
				typeof openHeight === 'number',
			// Sidebar meta boxes render in the settings sidebar. Counting
			// them here showed an empty pane on post types that only
			// register side meta boxes.
			hasAnyVisible:
				isMetaBoxLocationVisible( 'normal' ) ||
				isMetaBoxLocationVisible( 'advanced' ),
		};
	}, [] );
}

function MetaBoxesMain() {
	const { isOpen, openHeight, isPinned, hasAnyVisible } =
		useMetaBoxesMainState();
	const { set: setPreference } = useDispatch( preferencesStore );
	// Pixel height from a drag in this session. While set, the 80% restore cap
	// does not apply, including if the pane is collapsed and opened again.
	const [ sessionHeight, setSessionHeight ] = useState< number >();

	const isShort = useMediaQuery( '(max-height: 549px)' );

	const [ { min = 0, max }, setHeightConstraints ] =
		useState< HeightConstraints >( () => ( {} ) );
	// Keeps the resizable area’s size constraints updated taking into account
	// editor notices. The constraints are also used to derive the value for the
	// aria-valuenow attribute on the separator.
	const effectSizeConstraints = useRefEffect( ( node: HTMLElement ) => {
		const container = node.closest< HTMLElement >(
			'.interface-interface-skeleton__content'
		);
		if ( ! container ) {
			return;
		}
		const noticeContainer =
			container.querySelector< HTMLElement >( '.editor-notices' );
		const resizeHandle = container.querySelector< HTMLElement >(
			'.edit-post-meta-boxes-main__presenter'
		);
		const deriveConstraints = () => {
			const fullHeight = container.offsetHeight;
			let nextMax = fullHeight;
			if ( noticeContainer ) {
				nextMax -= noticeContainer.offsetHeight;
			}
			const nextMin = resizeHandle?.offsetHeight ?? 0;
			setHeightConstraints( { min: nextMin, max: nextMax } );
		};
		const observer = new window.ResizeObserver( deriveConstraints );
		observer.observe( container );
		if ( noticeContainer ) {
			observer.observe( noticeContainer );
		}
		return () => observer.disconnect();
	}, [] );
	const metaBoxesMainRef = useRef< HTMLElement >( undefined );
	const setMainRefs = useMergeRefs( [
		metaBoxesMainRef,
		effectSizeConstraints,
	] );

	// Inline, the content area scrolls the canvas; pinned, the canvas scrolls
	// itself (the canvas hands its own offset back when unpinned). Carry the
	// content area's offset into the canvas when pinning. It is tracked while
	// inline because the content area has already stopped scrolling, and so
	// reset to 0, by the time the pinned layout is in place.
	const inlineScrollTopRef = useRef( 0 );
	useLayoutEffect( () => {
		const content = metaBoxesMainRef.current?.closest< HTMLElement >(
			'.interface-interface-skeleton__content'
		);
		if ( ! content ) {
			return;
		}
		if ( isPinned ) {
			const canvas = content.querySelector< HTMLIFrameElement >(
				'iframe[name="editor-canvas"]'
			)?.contentDocument;
			if ( canvas ) {
				canvas.scrollingElement!.scrollTop = inlineScrollTopRef.current;
			}
			return;
		}
		const track = () => {
			inlineScrollTopRef.current = content.scrollTop;
		};
		track();
		content.addEventListener( 'scroll', track );
		return () => content.removeEventListener( 'scroll', track );
	}, [ isPinned ] );

	const separatorRef = useRef< HTMLButtonElement >( undefined );
	const separatorHelpId = useId();

	const heightRef = useRef< number >( undefined );

	const getAriaValueNow = ( height: number ) =>
		Math.round( ( ( height - min ) / ( max! - min ) ) * 100 );
	const persistIsOpen = ( to = ! isOpen ) =>
		setPreference( 'core/edit-post', 'metaBoxesMainIsOpen', to );

	/**
	 * @param candidateHeight Height in pixels or 'auto'.
	 * @param isPersistent    Whether to persist the height in preferences.
	 */
	const applyHeight = (
		candidateHeight: number | 'auto' = 'auto',
		isPersistent?: boolean
	) => {
		let styleHeight;
		if ( candidateHeight === 'auto' ) {
			isPersistent = false; // Just in case — “auto” should never persist.
			styleHeight = candidateHeight;
		} else {
			candidateHeight = Math.min(
				max!,
				Math.max( min, candidateHeight )
			);
			heightRef.current = candidateHeight;
			styleHeight = `${ candidateHeight }px`;
		}
		if ( isPersistent ) {
			setPreference(
				'core/edit-post',
				'metaBoxesMainOpenHeight',
				candidateHeight
			);
		}
		// Applies imperative DOM updates only when not persisting the value
		// because otherwise it's done by the subsequent render.
		else {
			metaBoxesMainRef.current!.style.height = styleHeight;
			if ( ! isShort && candidateHeight !== 'auto' ) {
				separatorRef.current!.ariaValueNow = String(
					getAriaValueNow( candidateHeight )
				);
			}
		}
	};

	// useDrag includes keyboard support with arrow keys emulating a drag.
	// TODO: Support more/all keyboard interactions from the window splitter pattern:
	// https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/
	const bindDragGesture = useDrag(
		( {
			movement,
			first,
			last,
			memo,
			tap,
			args,
		}: DragGestureState ): DragGestureState[ 'memo' ] | void => {
			const pane = metaBoxesMainRef.current!;
			const [ , yMovement ] = movement;
			if ( first ) {
				pane.classList.add( 'is-resizing' );
				let fromHeight = heightRef.current ?? pane.offsetHeight;
				if ( isOpen ) {
					// Starts from max in case shortening the window has imposed it.
					if ( fromHeight > max! ) {
						fromHeight = max!;
					}
				} else {
					fromHeight = min;
				}
				applyHeight( fromHeight - yMovement );
				return { fromHeight };
			}

			if ( ! first && ! last && ! tap ) {
				applyHeight( memo!.fromHeight - yMovement );
				return memo;
			}
			// Here, `last === true` – it’s the final event of the gesture.

			pane.classList.remove( 'is-resizing' );
			if ( tap ) {
				const [ onTap ] = args;
				onTap?.();
				return;
			}
			// A drag this session may exceed the 80% restore cap.
			setSessionHeight( heightRef.current );
			const nextIsOpen = heightRef.current! > min;
			persistIsOpen( nextIsOpen );
			// Persists height only if still open. This is so that when closed by a drag the
			// prior height can be restored by the toggle button instead of having to drag
			// the pane open again.
			applyHeight( heightRef.current, nextIsOpen );
		},
		{ keyboardDisplacement: 20, filterTaps: true }
	);

	if ( ! hasAnyVisible ) {
		return;
	}

	const contents = (
		<div
			// The class name 'edit-post-layout__metaboxes' is retained because some plugins use it.
			className="edit-post-layout__metaboxes edit-post-meta-boxes-main__liner"
			// Inline meta boxes stay in the scroll area, so they are never hidden.
			hidden={ isPinned ? ! isOpen : undefined }
		>
			<MetaBoxes location="normal" />
			<MetaBoxes location="advanced" />
		</div>
	);

	// Height applies only while pinned. A short window grows with the boxes
	// instead of taking a fixed slice of the screen.
	let usedHeight;
	if ( isPinned ) {
		if ( ! isOpen ) {
			usedHeight = min;
		} else if ( isShort ) {
			usedHeight = 'auto';
		} else if ( typeof sessionHeight === 'number' ) {
			usedHeight = sessionHeight;
		} else if ( typeof openHeight === 'number' ) {
			usedHeight = `min(${ openHeight }px, ${ MAX_RESTORED_HEIGHT })`;
		} else {
			usedHeight = DEFAULT_PINNED_HEIGHT;
		}
	}

	const usedAriaValueNow = ( () => {
		if ( max === undefined || ! isPinned || ! isOpen ) {
			return 50;
		}
		if ( typeof openHeight !== 'number' ) {
			return 50;
		}
		const restored =
			typeof sessionHeight === 'number'
				? sessionHeight
				: Math.min( openHeight, max * 0.8 );
		return getAriaValueNow( restored );
	} )();

	const paneLabel = __( 'Meta Boxes' );
	const pinToBottom = () => {
		setPreference( 'core/edit-post', 'metaBoxesMainIsPinned', true );
		setPreference( 'core/edit-post', 'metaBoxesMainIsOpen', true );
	};
	const unpin = () => {
		setPreference( 'core/edit-post', 'metaBoxesMainIsPinned', false );
	};

	// The toggle button. It also resizes when the viewport is tall to provide
	// a larger hit area than the small separator button.
	const toggle = (
		<button
			aria-expanded={ isOpen }
			// Toggles for all clicks when short and only keyboard “clicks” when
			// resizable because pointer input is handled by the drag gesture.
			onClick={ ( { detail } ) => {
				if ( isShort || ! detail ) {
					persistIsOpen();
				}
			} }
			// Passes a toggle callback that the drag gesture handler calls when
			// it interprets the input as a click/tap.
			{ ...( ! isShort && bindDragGesture( persistIsOpen ) ) }
		>
			{ paneLabel }
			<WCIcon icon={ isOpen ? chevronUp : chevronDown } />
		</button>
	);

	// The separator button that provides a11y for resizing.
	const separator = isPinned && ! isShort && (
		<>
			<Tooltip.Root>
				<Tooltip.Trigger
					render={
						<button
							ref={ separatorRef }
							role="separator" // eslint-disable-line jsx-a11y/no-interactive-element-to-noninteractive-role
							aria-valuenow={ usedAriaValueNow }
							aria-label={ __( 'Drag to resize' ) }
							aria-describedby={ separatorHelpId }
							{ ...bindDragGesture() }
						/>
					}
				/>
				<Tooltip.Popup>{ __( 'Drag to resize' ) }</Tooltip.Popup>
			</Tooltip.Root>
			<VisuallyHidden id={ separatorHelpId }>
				{ __(
					'Use up and down arrow keys to resize the meta box pane.'
				) }
			</VisuallyHidden>
		</>
	);

	return (
		<NavigableRegion
			ariaLabel={ paneLabel }
			ref={ setMainRefs }
			className={ clsx(
				'edit-post-meta-boxes-main',
				isPinned ? 'is-pinned' : 'is-inline',
				isPinned && ! isShort && 'is-resizable'
			) }
			style={ isPinned ? { height: usedHeight } : undefined }
		>
			<div className="edit-post-meta-boxes-main__presenter">
				{ isPinned ? (
					<>
						{ toggle }
						<button
							type="button"
							className="edit-post-meta-boxes-main__pin"
							onClick={ unpin }
						>
							{ __( 'Unpin' ) }
						</button>
						{ separator }
					</>
				) : (
					<>
						<span className="edit-post-meta-boxes-main__label">
							{ paneLabel }
						</span>
						<button
							type="button"
							className="edit-post-meta-boxes-main__pin"
							onClick={ pinToBottom }
						>
							{ __( 'Pin to bottom' ) }
						</button>
					</>
				) }
			</div>
			{ contents }
		</NavigableRegion>
	);
}

function Layout( {
	postId: initialPostId,
	postType: initialPostType,
	settings,
	initialEdits,
}: LayoutProps ) {
	useEditPostCommands();
	const { createErrorNotice } = useDispatch( noticesStore );
	const {
		currentPost: { postId: currentPostId, postType: currentPostType },
		onNavigateToEntityRecord,
		onNavigateToPreviousEntityRecord,
	} = useNavigateToEntityRecord(
		initialPostId,
		initialPostType,
		'post-only'
	);

	// Keep the latest navigation state in a ref so that `onActionPerformed`
	// doesn't change identity every time the entity history changes.
	const navigationStateRef = useRef< NavigationState >( {} );
	useEffect( () => {
		navigationStateRef.current = {
			currentPostId,
			currentPostType,
			onNavigateToPreviousEntityRecord,
		};
	}, [ currentPostId, currentPostType, onNavigateToPreviousEntityRecord ] );

	const isEditingTemplate = currentPostType === 'wp_template';
	const {
		mode,
		isFullscreenActive,
		hasResolvedMode,
		hasActiveMetaboxes,
		hasBlockSelected,
		showIconLabels,
		isDistractionFree,
		showMetaBoxes,
		isWelcomeGuideVisible,
		templateId,
	} = useSelect(
		( select ) => {
			const { get } = select( preferencesStore );
			const { isFeatureActive, hasMetaBoxes } = select( editPostStore );
			const { canUser, getPostType, getTemplateId } = unlock(
				select( coreStore )
			);

			const supportsTemplateMode = settings.supportsTemplateMode;
			const isViewable =
				getPostType( currentPostType )?.viewable ?? false;
			const canViewTemplate = canUser( 'read', {
				kind: 'postType',
				name: 'wp_template',
			} );
			const { getBlockSelectionStart, isZoomOut } = unlock(
				select( blockEditorStore )
			);
			const { getEditorMode, getDefaultRenderingMode } = unlock(
				select( editorStore )
			);
			const isNotDesignPostType =
				! DESIGN_POST_TYPES.includes( currentPostType );
			const isDirectlyEditingPattern =
				currentPostType === 'wp_block' &&
				! onNavigateToPreviousEntityRecord;
			const _templateId = getTemplateId( currentPostType, currentPostId );
			const defaultMode = getDefaultRenderingMode( currentPostType );

			return {
				mode: getEditorMode(),
				isFullscreenActive: isFeatureActive( 'fullscreenMode' ),
				hasActiveMetaboxes: hasMetaBoxes(),
				hasResolvedMode:
					defaultMode === 'template-locked'
						? !! _templateId
						: defaultMode !== undefined,
				hasBlockSelected: !! getBlockSelectionStart(),
				showIconLabels: get( 'core', 'showIconLabels' ),
				isDistractionFree: get( 'core', 'distractionFree' ),
				showMetaBoxes:
					( isNotDesignPostType && ! isZoomOut() ) ||
					isDirectlyEditingPattern,
				isWelcomeGuideVisible: isFeatureActive( 'welcomeGuide' ),
				templateId:
					supportsTemplateMode &&
					isViewable &&
					canViewTemplate &&
					! isEditingTemplate
						? _templateId
						: null,
			};
		},
		[
			currentPostType,
			currentPostId,
			isEditingTemplate,
			settings.supportsTemplateMode,
			onNavigateToPreviousEntityRecord,
		]
	);

	useMetaBoxInitialization( hasActiveMetaboxes && hasResolvedMode );

	const showMetaBoxesMain = ! isDistractionFree && showMetaBoxes;
	const { isPinned: areMetaBoxesPinned, hasAnyVisible: hasMainMetaBoxes } =
		useMetaBoxesMainState();
	// Inline meta boxes follow the canvas in the content area, which then has
	// to scroll both. The canvas keeps the parent window as its viewport, so
	// `vh` does not grow with the content, and this scroller moves the document.
	const iframeProps = useMemo(
		() => ( {
			fitContent:
				showMetaBoxesMain && hasMainMetaBoxes && ! areMetaBoxesPinned,
		} ),
		[ showMetaBoxesMain, hasMainMetaBoxes, areMetaBoxesPinned ]
	);

	// Set the right context for the command palette
	const commandContext = hasBlockSelected
		? 'block-selection-edit'
		: 'entity-edit';
	useCommandContext( commandContext );
	const styles = useEditorStyles( settings );
	const editorSettings = useMemo(
		() => ( {
			...settings,
			styles,
			onNavigateToEntityRecord,
			onNavigateToPreviousEntityRecord,
		} ),
		[
			settings,
			styles,
			onNavigateToEntityRecord,
			onNavigateToPreviousEntityRecord,
		]
	);

	// We need to add the show-icon-labels class to the body element so it is applied to modals.
	if ( showIconLabels ) {
		document.body.classList.add( 'show-icon-labels' );
	} else {
		document.body.classList.remove( 'show-icon-labels' );
	}

	const navigateRegionsProps = useNavigateRegions();

	const className = clsx( 'edit-post-layout', 'is-mode-' + mode, {
		'has-metaboxes': hasActiveMetaboxes,
	} );

	function onPluginAreaError( name: string ) {
		createErrorNotice(
			sprintf(
				/* translators: %s: plugin name */
				__(
					'The "%s" plugin has encountered an error and cannot be rendered.'
				),
				name
			)
		);
	}

	const { createSuccessNotice } = useDispatch( noticesStore );

	const onActionPerformed = useCallback(
		( actionId: string, items: ActionItem[] ) => {
			switch ( actionId ) {
				case 'move-to-trash':
					{
						document.location.href = addQueryArgs( 'edit.php', {
							trashed: 1,
							post_type: items[ 0 ].type,
							ids: items[ 0 ].id,
						} );
					}
					break;
				case 'permanently-delete':
					{
						document.location.href = addQueryArgs( 'edit.php', {
							deleted: 1,
							post_type: items[ 0 ].type,
						} );
					}
					break;
				case 'delete-post':
					{
						const navigationState = navigationStateRef.current;
						const deletedItem = items[ 0 ];

						// Only react if the deleted entity is the one being edited.
						if (
							String( deletedItem.id ) !==
								String( navigationState.currentPostId ) ||
							deletedItem.type !== navigationState.currentPostType
						) {
							break;
						}

						// If the deleted entity was reached by navigating from
						// another one (e.g. a post), go back to it. Otherwise
						// (e.g. it was opened directly), go to the list.
						if (
							navigationState.onNavigateToPreviousEntityRecord
						) {
							navigationState.onNavigateToPreviousEntityRecord();
						} else {
							document.location.href = addQueryArgs( 'edit.php', {
								post_type: deletedItem.type,
								deleted: 1,
							} );
						}
					}
					break;
				case 'duplicate-post':
					{
						const newItem = items[ 0 ];
						const title =
							typeof newItem.title === 'string'
								? newItem.title
								: newItem.title?.rendered;
						createSuccessNotice(
							sprintf(
								// translators: %s: Title of the created post or template, e.g: "Hello world".
								__( '"%s" successfully created.' ),
								decodeEntities( title! ) || __( '(no title)' )
							),
							{
								type: 'snackbar',
								id: 'duplicate-post-action',
								actions: [
									{
										label: __( 'Edit' ),
										onClick: () => {
											const postId = newItem.id;
											document.location.href =
												addQueryArgs( 'post.php', {
													post: postId,
													action: 'edit',
												} );
										},
									},
								],
							}
						);
					}
					break;
			}
		},
		[ createSuccessNotice ]
	);

	const initialPost = useMemo( () => {
		return {
			type: initialPostType,
			id: initialPostId,
		};
	}, [ initialPostType, initialPostId ] );

	const backButton =
		useViewportMatch( 'medium' ) && isFullscreenActive ? (
			<BackButton initialPost={ initialPost } />
		) : null;

	const adminPrimary = useMemo( () => getAdminThemeColors().primary, [] );

	return (
		<SlotFillProvider>
			<Tooltip.Provider>
				<ThemeProvider isRoot color={ { primary: adminPrimary } }>
					<ErrorBoundary canCopyContent>
						<WelcomeGuide postType={ currentPostType } />
						<div { ...navigateRegionsProps }>
							<Editor
								settings={ editorSettings }
								// The initial edits belong to the post the editor was
								// opened with, not to entities navigated to from it.
								initialEdits={
									currentPostId === initialPostId &&
									currentPostType === initialPostType
										? initialEdits
										: undefined
								}
								postType={ currentPostType }
								postId={ currentPostId }
								templateId={ templateId }
								className={ className }
								forceIsDirty={ hasActiveMetaboxes }
								// We should auto-focus the canvas (title) on load.
								// eslint-disable-next-line jsx-a11y/no-autofocus
								autoFocus={ ! isWelcomeGuideVisible }
								onActionPerformed={ onActionPerformed }
								iframeProps={ iframeProps }
								extraSidebarPanels={
									showMetaBoxes && (
										<MetaBoxes location="side" />
									)
								}
								extraContent={
									showMetaBoxesMain && <MetaBoxesMain />
								}
							>
								<PostLockedModal />
								<EditorInitialization />
								<FullscreenMode
									isActive={ isFullscreenActive }
								/>
								<BrowserURL />
								<UnsavedChangesWarning />
								<AutosaveMonitor />
								<LocalAutosaveMonitor />
								<EditPostKeyboardShortcuts />
								{ currentPostType === 'wp_block' && (
									<InitPatternModal />
								) }
								<PluginArea onError={ onPluginAreaError } />
								<PostEditorMoreMenu />
								{ backButton }
								<SnackbarNotices className="edit-post-layout__snackbar" />
								<UploadProgressSnackbar />
							</Editor>
						</div>
					</ErrorBoundary>
				</ThemeProvider>
			</Tooltip.Provider>
		</SlotFillProvider>
	);
}

export default Layout;
