import { store as blocksStore } from '@wordpress/blocks';
import {
	registerCoreBlocks,
	__experimentalRegisterExperimentalCoreBlocks,
} from '@wordpress/block-library';
import deprecated from '@wordpress/deprecated';
import { createRoot, StrictMode } from '@wordpress/element';
import { dispatch, resolveSelect, select } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	registerLegacyWidgetBlock,
	registerWidgetGroupBlock,
} from '@wordpress/widgets';
import {
	store as editorStore,
	privateApis as editorPrivateApis,
	registerCoreBlockBindingsSources,
} from '@wordpress/editor';
import { store as coreDataStore } from '@wordpress/core-data';
import type { Post } from '@wordpress/core-data';
import apiFetch from '@wordpress/api-fetch';
import Layout from './components/layout';
import { unlock } from './lock-unlock';
import type { EditPostSettings } from './components/layout/types';

const { BackButton: __experimentalMainDashboardButton } =
	unlock( editorPrivateApis );

const { enablePreloadMultiUse, clearPreloadedData } = unlock(
	apiFetch.privateApis
);

/**
 * Initializes and returns an instance of Editor.
 *
 * @param id           Unique identifier for editor instance.
 * @param postType     Post type of the post to edit.
 * @param postId       ID of the post to edit.
 * @param settings     Editor settings object.
 * @param initialEdits Programmatic edits to apply initially, to be
 *                     considered as non-user-initiated (bypass for
 *                     unsaved changes prompt).
 */
export function initializeEditor(
	id: string,
	postType: string,
	postId: number,
	settings: EditPostSettings,
	initialEdits: Record< string, unknown >
) {
	const target = document.getElementById( id );
	const root = createRoot( target! );

	dispatch( preferencesStore ).setDefaults( 'core/edit-post', {
		fullscreenMode: true,
		themeStyles: true,
		welcomeGuide: true,
		welcomeGuideTemplate: true,
	} );

	dispatch( preferencesStore ).setDefaults( 'core', {
		allowRightClickOverrides: true,
		editorMode: 'visual',
		fixedToolbar: false,
		hiddenBlockTypes: [],
		inactivePanels: [],
		openPanels: [ 'post-status' ],
		showBlockBreadcrumbs: true,
		showIconLabels: false,
		showListViewByDefault: false,
		enableChoosePatternModal: true,
		isPublishSidebarEnabled: true,
		showCollaborationCursor: false,
		showCollaborationBlockHighlight: false,
		showCollaborationJoinNotifications: true,
		showCollaborationLeaveNotifications: true,
		showCollaborationPostSaveNotifications: true,
	} );

	if ( window.__clientSideMediaProcessing ) {
		dispatch( preferencesStore ).setDefaults( 'core/media', {
			requireApproval: true,
			optimizeOnUpload: true,
		} );
	}

	dispatch( blocksStore ).reapplyBlockTypeFilters();

	registerCoreBlocks();
	registerCoreBlockBindingsSources();
	registerLegacyWidgetBlock( { inserter: false } );
	registerWidgetGroupBlock( { inserter: false } );
	if ( globalThis.IS_GUTENBERG_PLUGIN ) {
		__experimentalRegisterExperimentalCoreBlocks!();
	}

	// Show a console log warning if the browser is not in Standards rendering mode.
	const documentMode =
		document.compatMode === 'CSS1Compat' ? 'Standards' : 'Quirks';
	if ( documentMode !== 'Standards' ) {
		// eslint-disable-next-line no-console
		console.warn(
			"Your browser is using Quirks Mode. \nThis can cause rendering issues such as blocks overlaying meta boxes in the editor. Quirks Mode can be triggered by PHP errors or HTML code appearing before the opening <!DOCTYPE html>. Try checking the raw page source or your site's PHP error log and resolving errors there, removing any HTML before the doctype, or disabling plugins."
		);
	}

	// Prevent the default browser action for files dropped outside of dropzones.
	window.addEventListener( 'dragover', ( e ) => e.preventDefault(), false );
	window.addEventListener( 'drop', ( e ) => e.preventDefault(), false );

	// Drive the resolvers whose data `createPreloadingMiddleware`
	// already has cached so every metadata entry they touch is
	// `finished` by the time React mounts — no `setTimeout(0)`
	// resolution dance on first render. Multi-use lets a single
	// preloaded URL back several selectors (e.g. /wp/v2/settings GET +
	// OPTIONS serves `getEntityConfig`, `canUser`, `getEntityRecord`).
	enablePreloadMultiUse();
	const preloadedResolutions = preloadResolutions( postType, postId );

	preloadedResolutions.finally( () => {
		// Anything not consumed by the kickoff falls through to a real
		// network request from here on. `clearPreloadedData` logs which
		// preload entries (if any) were never served.
		clearPreloadedData();
		if ( postType && postId ) {
			const post = select( coreDataStore ).getEntityRecord< Post >(
				'postType',
				postType,
				postId
			);
			if ( post ) {
				dispatch( editorStore ).setupEditor(
					post,
					initialEdits,
					settings.template
				);
			}
		}
		root.render(
			<StrictMode>
				<Layout
					settings={ settings }
					postId={ postId }
					postType={ postType }
					initialEdits={ initialEdits }
				/>
			</StrictMode>
		);
	} );

	return root;
}

/**
 * Drive resolvers to completion against the preload cache before React
 * mounts. Two phases: known-up-front args (post id + type), then args
 * derived from phase-1 state (post slug → template, current global
 * styles id → record + canUser).
 *
 * @param postType Current post type.
 * @param postId   Current post id.
 * @return Resolves when the kickoff resolvers settle.
 */
async function preloadResolutions( postType: string, postId: number ) {
	const core = resolveSelect( coreDataStore );
	const coreSelect = select( coreDataStore );

	try {
		await Promise.all( [
			core.getCurrentUser(),
			core.getEntityConfig( 'postType', postType ),
			core.getEntityConfig( 'taxonomy', 'category' ),
			core.getEntityConfig( 'root', 'site' ),
			core.getEntityRecords( 'root', 'taxonomy' ),
			core.getCurrentTheme(),
			// Forward-resolver alias of `getCurrentTheme` with its own
			// resolution metadata, so it needs a separate kick.
			core.getThemeSupports(),
			core.getBlockPatternCategories(),
			core.__experimentalGetCurrentGlobalStylesId(),
			core.__experimentalGetCurrentThemeBaseGlobalStyles(),
			core.__experimentalGetCurrentThemeGlobalStylesVariations(),
			core.getEntityRecord( 'root', '__unstableBase' ),
			core.canUser( 'read', { kind: 'root', name: 'site' } ),
			core.canUser( 'create', { kind: 'postType', name: 'attachment' } ),
			core.canUser( 'create', { kind: 'postType', name: 'page' } ),
			core.canUser( 'create', { kind: 'postType', name: 'wp_block' } ),
			core.canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} ),
			// The inspector requests the entity form config when the document
			// sidebar mounts. The args must match the `useViewConfig` call in
			// `@wordpress/views` exactly for the resolution (and its preload
			// entry) to be shared.
			...( postType
				? [
						unlock( core ).getViewConfig( 'postType', postType, {
							fields: 'form',
						} ),
						// The fields of the post type, which the DataForm post
						// summary reads with `useFields`. The summary reports a
						// failure of its own, so this must not cut the rest of
						// the kickoff short.
						unlock( core )
							.getFieldsConfig( 'postType', postType )
							.catch( () => {} ),
					]
				: [] ),
			// The actions of the post type, which the actions menu of the
			// document sidebar reads with `useEntityActions`. It reports a failure
			// of its own, so this must not cut the rest of the kickoff short.
			...( postType
				? [
						unlock( core )
							.getEntityActionsConfig( 'postType', postType )
							.catch( () => {} ),
					]
				: [] ),
			// Per-post resolvers. `getPostType` and `getEditedEntityRecord`
			// are shorthand/forward-resolver aliases with their own
			// resolution metadata, so they need separate kicks.
			...( postType && postId
				? [
						core.getPostType( postType ),
						core.getEntityRecord( 'postType', postType, postId ),
						core.getEditedEntityRecord(
							'postType',
							postType,
							postId
						),
						core.getDefaultTemplateId( { slug: 'front-page' } ),
						core.canUser( 'create', {
							kind: 'postType',
							name: postType,
						} ),
					]
				: [] ),
		] );

		// Phase 2: read derived data out of state.
		const tasks = [];

		if ( coreSelect.canUser( 'read', { kind: 'root', name: 'site' } ) ) {
			tasks.push( core.getEntityRecord( 'root', 'site' ) );
		}

		const globalStylesId =
			coreSelect.__experimentalGetCurrentGlobalStylesId();
		if ( globalStylesId ) {
			tasks.push(
				core.canUser( 'update', {
					kind: 'root',
					name: 'globalStyles',
					id: globalStylesId,
				} )
			);
		}

		if ( postType && postId ) {
			// The autosave request is scoped to the current user, so it can
			// only be kicked once `getCurrentUser` has resolved above. The args
			// must match `isEditedPostAutosaveable` in `@wordpress/editor`
			// exactly, or the resolution is not shared and the editor refetches.
			const currentUserId = coreSelect.getCurrentUser()?.id;
			if ( currentUserId !== undefined ) {
				tasks.push(
					core.getAutosave( postType, postId, currentUserId )
				);
			}

			const post = coreSelect.getEntityRecord< Post >(
				'postType',
				postType,
				postId
			);
			if ( post ) {
				// Mirrors core-data's `getDefaultTemplate` slug formula.
				let slug = 'page' === postType ? 'page' : 'single-' + postType;
				if ( post.slug ) {
					slug += '-' + post.slug;
				}
				tasks.push( core.getDefaultTemplateId( { slug } ) );
			}
		}

		if ( tasks.length ) {
			await Promise.all( tasks );
		}

		// Phase 3: requests whose capability check only resolved in phase 2.
		if ( globalStylesId ) {
			if (
				coreSelect.canUser( 'update', {
					kind: 'root',
					name: 'globalStyles',
					id: globalStylesId,
				} )
			) {
				await core.getEntityRecord(
					'root',
					'globalStyles',
					globalStylesId
				);
			} else {
				// Fetch for non-admin users using view context.
				await core.getEntityRecord(
					'root',
					'globalStyles',
					globalStylesId,
					{ context: 'view' }
				);
			}
		}
	} catch {
		// Resolver failures here would also surface on demand; don't block render.
	}
}

/**
 * Used to reinitialize the editor after an error. Now it's a deprecated noop function.
 */
export function reinitializeEditor() {
	deprecated( 'wp.editPost.reinitializeEditor', {
		since: '6.2',
		version: '6.3',
	} );
}

export { default as __experimentalFullscreenModeClose } from './components/back-button/fullscreen-mode-close';
export { __experimentalMainDashboardButton };
export { store } from './store';
export * from './deprecated';
