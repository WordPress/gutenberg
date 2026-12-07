import {
	Fragment,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
} from '@wordpress/element';
import type { ComponentProps, ComponentType, ReactNode } from 'react';
import { useDispatch, useSelect, useRegistry } from '@wordpress/data';
import {
	EntityProvider,
	useEntityBlockEditor,
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import {
	BlockEditorProvider,
	BlockContextProvider,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { privateApis as editPatternsPrivateApis } from '@wordpress/patterns';
import { createBlock, type TemplateItem } from '@wordpress/blocks';
import type { EditorSettings, PostRecord } from '../../store/types';
import withRegistryProvider from './with-registry-provider';
import { store as editorStore } from '../../store';
import useAutosaveNotice from './use-autosave-notice';
import useSuggestionReviewNotice from './use-suggestion-review-notice';
import { useSuggestPostEditGuard } from '../suggestion-mode/use-suggest-post-edit-guard';
import useBlockEditorSettings from './use-block-editor-settings';
import { unlock } from '../../lock-unlock';
import DisableNonPageContentBlocks from './disable-non-page-content-blocks';
import NavigationBlockEditingMode from './navigation-block-editing-mode';
import { useHideBlocksFromInserter } from './use-hide-blocks-from-inserter';
import { useRevisionBlocks } from './use-revision-blocks';
import useCommands from '../commands';
import useUploadSaveLock from './use-upload-save-lock';
import useNetworkReconnect from './use-network-reconnect';
import BlockRemovalWarnings from '../block-removal-warnings';
import StartPageOptions from '../start-page-options';
import KeyboardShortcutHelpModal from '../keyboard-shortcut-help-modal';
import StartTemplateOptions from '../start-template-options';
import EditorKeyboardShortcuts from '../global-keyboard-shortcuts';
import EditorKeyboardShortcutsRegister from '../global-keyboard-shortcuts/register-shortcuts';
import PatternRenameModal from '../pattern-rename-modal';
import PatternDuplicateModal from '../pattern-duplicate-modal';
import TemplatePartMenuItems from '../template-part-menu-items';
import MediaEditorModalMount from '../media/media-editor-modal';
import { getCanvasWidthByDeviceType } from '../../utils/device-type';
import {
	SuggestionSessionProvider,
	SuggestionAutoSave,
	SuggestionStoreInterceptor,
	SuggestionUndoGuard,
	SuggestionNoteGC,
	SuggestionDecisionRefresh,
	SuggestionMarkerGuard,
	SuggestionAnnotations,
	SuggestionAuthorColors,
	RevealSelectedSuggestion,
	SuggestionDeletionKeyboard,
	SuggestionAdditionKeyboard,
	SuggestionFormatKeyboard,
	SuggestionMultiBlockFormatNotice,
	SuggestionContentReconciler,
	registerSuggestionOverlayFilter,
	registerClipboardSuggestionStrip,
	isSuggestionModeEnabled,
	MoveGhostsProvider,
} from '../suggestion-mode';
import { registerSuggestionFormat } from '../inline-suggestions';
import SuggestionFormatEdit from '../collab-sidebar/suggestion-format-edit';
import { isRenderedOnItsOwn } from './template-around';

const { ExperimentalBlockEditorProvider } = unlock( blockEditorPrivateApis );
const { PatternsMenuItems } = unlock( editPatternsPrivateApis );
const { PrivateEntityProvider } = unlock( coreDataPrivateApis );

/*
 * Register the suggestion overlay filters once when the editor provider
 * module loads, but only when the Suggestion Mode experiment is on — the
 * filters add per-block work (context lookups, store subscriptions) for
 * every user otherwise. The flag is written by PHP before any editor script
 * evaluates, so a module-scope check is safe.
 */
if ( isSuggestionModeEnabled() ) {
	registerSuggestionOverlayFilter();
}

// Register the inline suggestion marker formats so rich-text round-trips
// suggestion markers in block content and the annotations API can decorate
// them. It has no toolbar entry: suggestions are created by editing in Suggest
// mode, not from a control. Its `edit` selects the note of the marker under
// the caret. Idempotent, so it's safe globally.
registerSuggestionFormat( SuggestionFormatEdit );

// Keep suggestion markers, `metadata.suggestion` and `metadata.noteId` off the
// clipboard. Registered unconditionally for the same reason as the format:
// content that already carries markers outlives the experiment flag, and a
// paste into another post has no way to resolve ids from this one.
registerClipboardSuggestionStrip();

/*
 * With the experiment off the suggestion session (and its block-tree
 * subscriptions) never mounts; consumers fall back to the context default,
 * which is inert.
 */
const MaybeSuggestionSessionProvider = isSuggestionModeEnabled()
	? SuggestionSessionProvider
	: Fragment;

/*
 * Computes the document-wide pending-move ghost index once per store change
 * and shares it over context, so the per-block class-name HOC reads its slice
 * instead of every block scanning the whole tree (N x O(N)). Move ghosts
 * render in every intent, so this is gated on the experiment only.
 */
const MaybeMoveGhostsProvider = isSuggestionModeEnabled()
	? MoveGhostsProvider
	: Fragment;

const noop = () => {};

/**
 * These are global entities that are only there to split blocks into logical units
 * They don't provide a "context" for the current post/page being rendered.
 * So we should not use their ids as post context. This is important to allow post blocks
 * (post content, post title) to be used within them without issues.
 */
const NON_CONTEXTUAL_POST_TYPES = [
	'wp_block',
	'wp_navigation',
	'wp_template_part',
];

type ProviderPost = PostRecord & {
	id: string | number;
	type: string;
	slug?: string;
};

/**
 * Depending on the post, template and template mode,
 * returns the appropriate blocks and change handlers for the block editor provider.
 *
 * @param post     Block list.
 * @param template Whether the page content has focus (and the surrounding template is inert). If `true` return page content blocks. Default `false`.
 * @param mode     Rendering mode.
 *
 * @example
 * ```jsx
 * const [ blocks, onInput, onChange ] = useBlockEditorProps( post, template, mode );
 * ```
 *
 * @return Block editor props.
 */
function useBlockEditorProps(
	post: ProviderPost,
	template: ProviderPost | null | undefined,
	mode: string | undefined
): ReturnType< typeof useEntityBlockEditor > {
	const revisionBlocks = useRevisionBlocks();
	const rootLevelPost = mode === 'template-locked' ? 'template' : 'post';
	const [ postBlocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		post.type,
		{ id: post.id }
	);
	const [ templateBlocks, onInputTemplate, onChangeTemplate ] =
		useEntityBlockEditor( 'postType', template?.type!, {
			id: template?.id,
		} );
	const maybeNavigationBlocks = useMemo( () => {
		if ( post.type === 'wp_navigation' ) {
			return [
				createBlock( 'core/navigation', {
					ref: post.id,
					// As the parent editor is locked with `templateLock`, the template locking
					// must be explicitly "unset" on the block itself to allow the user to modify
					// the block's content.
					templateLock: false,
				} ),
			];
		}
		return undefined;
	}, [ post.type, post.id ] );

	// It is important that we don't create a new instance of blocks on every change
	// We should only create a new instance if the blocks them selves change, not a dependency of them.
	const blocks = useMemo( () => {
		if ( maybeNavigationBlocks ) {
			return maybeNavigationBlocks;
		}

		if ( rootLevelPost === 'template' ) {
			return templateBlocks;
		}

		return postBlocks;
	}, [ maybeNavigationBlocks, rootLevelPost, templateBlocks, postBlocks ] );

	// In revisions mode, use the revision blocks and disable editing.
	if ( revisionBlocks !== null ) {
		return [ revisionBlocks, noop, noop ];
	}

	// Handle fallback to postBlocks outside of the above useMemo, to ensure
	// that constructed block templates that call `createBlock` are not generated
	// too frequently. This ensures that clientIds are stable.
	const disableRootLevelChanges =
		( !! template && mode === 'template-locked' ) ||
		post.type === 'wp_navigation';
	if ( disableRootLevelChanges ) {
		return [ blocks, noop, noop ];
	}

	return [
		blocks,
		rootLevelPost === 'post' ? onInput : onInputTemplate,
		rootLevelPost === 'post' ? onChange : onChangeTemplate,
	];
}

export interface ExperimentalEditorProviderProps {
	/** The post object. */
	post: ProviderPost;
	/** The editor settings. */
	settings: Partial< EditorSettings > & {
		autosave?: {
			editLink: string;
			crdtSnapshot?: string;
		};
		isPreviewMode?: boolean;
		template?: TemplateItem[];
	};
	/** Indicates if the editor is in recovery mode. */
	recovery?: boolean;
	/** The initial edits for the editor. */
	initialEdits?: Record< string, unknown >;
	/** The device type an entity opens at, one of those `setDeviceType` accepts. Each entity opens at the width it names, so a width set from the device preview is view state that does not follow the user into the next one. The current width is left alone when omitted. */
	initialViewport?: string;
	/** The rendering mode this editor stays in, one of `post-only` or `template-locked`. Unlike the `defaultRenderingMode` editor setting, which is a starting point the user's saved "Show template" preference overrides, this is what the editor is for: it wins over that preference, and the controls that switch modes are not offered. Use it where only one mode makes sense, such as the site editor screens that show the whole site. The mode is resolved normally when omitted. */
	renderingMode?: string;
	/** The child components. */
	children?: ReactNode;
	/** The block editor provider component to use. Defaults to ExperimentalBlockEditorProvider. */
	BlockEditorProviderComponent?: ComponentType<
		ComponentProps< typeof BlockEditorProvider > & {
			selection?: unknown;
			onChangeSelection?: ( selection: unknown ) => void;
		}
	>;
	/** The template object. */
	__unstableTemplate?: ProviderPost;
}

/**
 * This component provides the editor context and manages the state of the block editor.
 *
 * @example
 * ```jsx
 * <ExperimentalEditorProvider
 *   post={ post }
 *   settings={ settings }
 *   recovery={ recovery }
 *   initialEdits={ initialEdits }
 *   __unstableTemplate={ template }
 * >
 *   { children }
 * </ExperimentalEditorProvider>
 * ```
 */
export const ExperimentalEditorProvider = withRegistryProvider(
	( {
		post,
		settings,
		recovery,
		initialEdits,
		initialViewport,
		renderingMode: requestedRenderingMode,
		children,
		BlockEditorProviderComponent = ExperimentalBlockEditorProvider,
		__unstableTemplate: template,
	}: ExperimentalEditorProviderProps ) => {
		const hasTemplate = !! template;
		// A post rendered on its own has no other mode than `post-only`,
		// whatever mode the caller names. Waiting for a template would wait
		// forever, and leave the editor in the mode of the last post, such as
		// a page shown inside its template before Home.
		const renderedOnItsOwn = isRenderedOnItsOwn( post, template );
		const renderingMode =
			requestedRenderingMode && renderedOnItsOwn
				? 'post-only'
				: requestedRenderingMode;
		const {
			editorSettings,
			selection,
			isReady,
			mode,
			defaultMode,
			postTypeEntities,
			isInRevisionsMode,
			currentRevisionId,
			browserBackup,
		} = useSelect(
			( select ) => {
				const {
					getEditorSettings,
					getRenderingMode,
					__unstableIsEditorReady,
					getDefaultRenderingMode,
					isRevisionsMode: _isRevisionsMode,
					getCurrentRevisionId: _getCurrentRevisionId,
					getBrowserBackup: _getBrowserBackup,
				} = unlock( select( editorStore ) );
				const { getEntitiesConfig, getEntityRecordEdits } =
					select( coreStore );

				// A post rendered on its own is `post-only` from its first
				// render. The store only catches up once the effect below
				// dispatches, after paint, so reading it alone would render one
				// frame in the mode of the last post, with its lock.
				const _mode = renderedOnItsOwn
					? 'post-only'
					: getRenderingMode();
				// A caller that names the mode is stating what this context
				// is for, so it wins over the post type default and the
				// user's saved preference.
				const _defaultMode = renderedOnItsOwn
					? 'post-only'
					: ( renderingMode ?? getDefaultRenderingMode( post.type ) );
				/**
				 * To avoid content "flash", wait until rendering mode has been resolved.
				 * This is important for the initial render of the editor.
				 *
				 * - Wait for template to be resolved if the default mode is 'template-locked'.
				 * - Wait for default mode to be resolved otherwise.
				 */
				const hasResolvedDefaultMode =
					_defaultMode === 'template-locked'
						? hasTemplate
						: _defaultMode !== undefined;
				// Wait until the default mode is retrieved and start rendering canvas.
				const isRenderingModeReady = _defaultMode !== undefined;

				// Read selection directly from entity edits using the post prop,
				// bypassing getCurrentPostId() which lags behind in useEffect.
				const entityEdits = getEntityRecordEdits(
					'postType',
					post.type,
					post.id
				);

				return {
					editorSettings: getEditorSettings(),
					isReady: __unstableIsEditorReady(),
					mode: isRenderingModeReady ? _mode : undefined,
					defaultMode: hasResolvedDefaultMode
						? _defaultMode
						: undefined,
					selection: entityEdits?.selection,
					postTypeEntities:
						post.type === 'wp_template'
							? getEntitiesConfig( 'postType' )
							: null,
					isInRevisionsMode: _isRevisionsMode(),
					currentRevisionId: _getCurrentRevisionId(),
					browserBackup: _getBrowserBackup(),
				};
			},
			[ post.type, post.id, hasTemplate, renderedOnItsOwn, renderingMode ]
		);

		const shouldRenderTemplate = hasTemplate && mode !== 'post-only';
		const rootLevelPost = shouldRenderTemplate ? template : post;
		const defaultBlockContext = useMemo( () => {
			const postContext: {
				postId?: number | string;
				postType?: string;
			} = {};
			// If it is a template, try to inherit the post type from the name.
			if ( post.type === 'wp_template' ) {
				if ( post.slug === 'page' ) {
					postContext.postType = 'page';
				} else if ( post.slug === 'single' ) {
					postContext.postType = 'post';
				} else if ( post.slug!.split( '-' )[ 0 ] === 'single' ) {
					// If the slug is single-{postType}, infer the post type from the name.
					const postTypeNames =
						postTypeEntities?.map( ( entity ) => entity.name ) ||
						[];
					const match = post.slug!.match(
						`^single-(${ postTypeNames.join( '|' ) })(?:-.+)?$`
					);
					if ( match ) {
						postContext.postType = match[ 1 ];
					}
				}
			} else if (
				! NON_CONTEXTUAL_POST_TYPES.includes( rootLevelPost.type ) ||
				shouldRenderTemplate
			) {
				postContext.postId = post.id;
				postContext.postType = post.type;
			}

			return {
				...postContext,
				templateSlug:
					rootLevelPost.type === 'wp_template'
						? rootLevelPost.slug
						: undefined,
			};
		}, [
			shouldRenderTemplate,
			post.id,
			post.type,
			post.slug,
			rootLevelPost.type,
			rootLevelPost.slug,
			postTypeEntities,
		] );
		const { id, type } = rootLevelPost;
		const blockEditorSettings = useBlockEditorSettings(
			editorSettings,
			type,
			id,
			mode!
		);
		const [ blocks, onInput, onChange ] = useBlockEditorProps(
			post,
			template,
			mode
		);

		/*
		 * Resolved here rather than by dispatching `setDeviceType`, which reads
		 * the theme's breakpoints from the block editor store — the store this
		 * provider is the one to fill, and has not yet when it mounts.
		 */
		const initialCanvasWidth = getCanvasWidthByDeviceType(
			initialViewport!,
			(
				blockEditorSettings.__experimentalFeatures as
					{ viewport?: Record< string, unknown > } | undefined
			 )?.viewport
		);

		const {
			updatePostLock,
			setupEditor,
			updateEditorSettings,
			setCurrentTemplateId,
			setEditedPost,
			setRenderingMode,
			setCanvasWidth,
		} = unlock( useDispatch( editorStore ) );
		const { editEntityRecord } = useDispatch( coreStore );
		const registry = useRegistry();

		const onChangeSelection = useCallback(
			( newSelection: unknown ) => {
				editEntityRecord(
					'postType',
					post.type,
					post.id,
					{ selection: newSelection },
					{ undoIgnore: true }
				);
			},
			[ editEntityRecord, post.type, post.id ]
		);

		// Ideally this should be synced on each change and not just something you do once.
		useLayoutEffect( () => {
			// Assume that we don't need to initialize in the case of an error recovery.
			if ( recovery ) {
				return;
			}

			updatePostLock( settings.postLock! );
			// `setupEditor` may already have been dispatched by the
			// editor's pre-mount kickoff (see edit-post's
			// `initializeEditor`). Skip the redundant dispatch — it
			// would otherwise re-parse + reset blocks for new posts.
			if ( ! registry.select( editorStore ).__unstableIsEditorReady() ) {
				setupEditor( post, initialEdits, settings.template );
			}

			// The dependencies of the hook are omitted deliberately
			// We only want to run setupEditor (with initialEdits) only once per post.
			// A better solution in the future would be to split this effect into multiple ones.
		}, [] );

		// Manages the "more recent autosave" notice. Called after the mount
		// effect above so that its own mount effect runs once `setupEditor`
		// has populated the current post.
		useAutosaveNotice( {
			post,
			recovery: recovery!,
			settings,
		} );

		// Explains suggestion markers to a user who does not have Suggest
		// mode. Same ordering requirement as the autosave notice: it reads
		// the current post, which `setupEditor` populates above.
		useSuggestionReviewNotice();

		// Refuses direct post-level entity writes while suggesting.
		useSuggestPostEditGuard();

		// Synchronizes the active post with the state
		useEffect( () => {
			setEditedPost( post.type, post.id );
			return () => setEditedPost( null, null );
		}, [ post.type, post.id, setEditedPost ] );

		// Opens the entity at the width it asks for. Keyed on the entity as well
		// as the width, so that moving to another one leaves a width set from
		// the device preview behind.
		useEffect( () => {
			if ( initialViewport ) {
				setCanvasWidth( initialCanvasWidth );
			}
		}, [
			post.type,
			post.id,
			initialViewport,
			initialCanvasWidth,
			setCanvasWidth,
		] );

		// Synchronize the editor settings as they change.
		// Do it as a layout effect so that rendered UI with outdated settings is not painted.
		useLayoutEffect( () => {
			// Settings merge, so pass the prop even when `undefined`. That clears the
			// mode when this editor stays mounted but loses the prop, as when going
			// from Home to Navigation: both show the front page in the same editor.
			updateEditorSettings( { ...settings, renderingMode } );

			return () => updateEditorSettings( { renderingMode: undefined } );
		}, [ settings, renderingMode, updateEditorSettings ] );

		// Synchronizes the active template with the state.
		useEffect( () => {
			setCurrentTemplateId( template?.id );
		}, [ template?.id, setCurrentTemplateId ] );

		// Sets the right rendering mode when loading the editor.
		useEffect( () => {
			if ( defaultMode ) {
				setRenderingMode( defaultMode );
			}
		}, [ defaultMode, setRenderingMode ] );

		useHideBlocksFromInserter( post.type, mode! );

		// Register the editor commands.
		useCommands();

		// Lock post saving when media uploads are in progress (experimental feature).
		useUploadSaveLock();

		// Pause/resume media upload queue on network disconnect/reconnect.
		useNetworkReconnect();

		if ( ! isReady || ! mode ) {
			return null;
		}

		// Selections should not be synced when in revision or preview modes.
		const shouldSyncSelection =
			! isInRevisionsMode && ! settings.isPreviewMode;

		return (
			<EntityProvider kind="root" type="site">
				<PrivateEntityProvider
					kind="postType"
					type={ post.type }
					id={ post.id }
					revisionId={ currentRevisionId ?? undefined }
					revision={ browserBackup ?? undefined }
				>
					<BlockContextProvider value={ defaultBlockContext }>
						<BlockEditorProviderComponent
							value={ blocks }
							onChange={ onChange }
							onInput={ onInput }
							selection={
								shouldSyncSelection ? selection : undefined
							}
							onChangeSelection={
								shouldSyncSelection ? onChangeSelection : noop
							}
							settings={ blockEditorSettings }
							useSubRegistry={ false }
						>
							<MaybeSuggestionSessionProvider>
								<MaybeMoveGhostsProvider>
									{ children }
									{ ! settings.isPreviewMode && (
										<>
											<PatternsMenuItems />
											<TemplatePartMenuItems />
											{ mode === 'template-locked' && (
												<DisableNonPageContentBlocks />
											) }
											{ type === 'wp_navigation' && (
												<NavigationBlockEditingMode />
											) }
											<EditorKeyboardShortcutsRegister />
											<EditorKeyboardShortcuts />
											<KeyboardShortcutHelpModal />
											<BlockRemovalWarnings />
											<StartPageOptions />
											<StartTemplateOptions />
											<PatternRenameModal />
											<PatternDuplicateModal />
											{ isSuggestionModeEnabled() && (
												<>
													<SuggestionStoreInterceptor />
													<SuggestionUndoGuard />
													<SuggestionNoteGC />
													<SuggestionDecisionRefresh />
													<SuggestionMarkerGuard />
													<SuggestionAutoSave />
													<SuggestionAnnotations />
													<SuggestionAuthorColors />
													<RevealSelectedSuggestion />
													<SuggestionDeletionKeyboard />
													<SuggestionAdditionKeyboard />
													<SuggestionFormatKeyboard />
													<SuggestionMultiBlockFormatNotice />
													<SuggestionContentReconciler />
												</>
											) }
											<MediaEditorModalMount />
										</>
									) }
								</MaybeMoveGhostsProvider>
							</MaybeSuggestionSessionProvider>
						</BlockEditorProviderComponent>
					</BlockContextProvider>
				</PrivateEntityProvider>
			</EntityProvider>
		);
	}
);

export interface EditorProviderProps extends Omit<
	ExperimentalEditorProviderProps,
	'BlockEditorProviderComponent'
> {
	useSubRegistry?: boolean;
}

/**
 * This component establishes a new post editing context, and serves as the entry point for a new post editor (or post with template editor).
 *
 * It supports a large number of post types, including post, page, templates,
 * custom post types, patterns, template parts.
 *
 * All modification and changes are performed to the `@wordpress/core-data` store.
 *
 * @param props                    The component props.
 * @param props.post               The post object to edit. This is required.
 * @param props.__unstableTemplate The template object wrapper the edited post. This is optional and can only be used when the post type supports templates (like posts and pages).
 * @param props.settings           The settings object to use for the editor. This is optional and can be used to override the default settings.
 * @param props.children           Children elements for which the BlockEditorProvider context should apply. This is optional.
 *
 * @example
 * ```jsx
 * <EditorProvider
 *   post={ post }
 *   settings={ settings }
 *   __unstableTemplate={ template }
 * >
 *   { children }
 * </EditorProvider>
 * ```
 *
 * @return The rendered EditorProvider component.
 */
export function EditorProvider( props: EditorProviderProps ) {
	return (
		<ExperimentalEditorProvider
			{ ...props }
			BlockEditorProviderComponent={ BlockEditorProvider }
		>
			{ props.children }
		</ExperimentalEditorProvider>
	);
}

export default EditorProvider;
