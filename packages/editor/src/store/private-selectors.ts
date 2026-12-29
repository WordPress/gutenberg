import { store as blockEditorStore } from '@wordpress/block-editor';
import { createSelector, createRegistrySelector } from '@wordpress/data';
import {
	layout,
	symbol,
	navigation,
	page as pageIcon,
	verse,
} from '@wordpress/icons';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	getRenderingMode,
	getCurrentPost,
	getCurrentPostType,
	getCurrentPostId,
	getCurrentPostAttribute,
	getEditorSettings,
	getCurrentPostRevisionsCount,
} from './selectors';
import {
	getEntityFields as _getEntityFields,
	isEntityReady as _isEntityReady,
} from '../dataviews/store/private-selectors';
import { unlock } from '../lock-unlock';
import { STORE_NAME } from './constants';
import type { EditorState } from './types';

const EMPTY_INSERTION_POINT = {
	rootClientId: undefined,
	insertionIndex: undefined,
	filterValue: undefined,
};

const { getTemplatePartIcon } = unlock( coreDataPrivateApis );

/**
 * These are rendering modes that the editor supports.
 */
const RENDERING_MODES = [ 'post-only', 'template-locked' ];

/**
 * Get the inserter.
 *
 * @param {Object} state Global application state.
 *
 * @return {Object} The root client ID, index to insert at and starting filter value.
 */
export const getInserter = createRegistrySelector( ( select ) =>
	createSelector(
		( state: EditorState ) => {
			if ( typeof state.blockInserterPanel === 'object' ) {
				return state.blockInserterPanel;
			}

			if ( getRenderingMode( state ) === 'template-locked' ) {
				const {
					getBlocksByName,
					getSelectedBlockClientId,
					getBlockParents,
					getBlockOrder,
				} = select( blockEditorStore );
				const [ postContentClientId ] =
					getBlocksByName( 'core/post-content' );
				if ( postContentClientId ) {
					const selectedBlockClientId = getSelectedBlockClientId();

					// If a block inside Post Content is selected,
					// let the inserter use its default logic for determining the
					// insertion position by returning an empty insertion point.
					if (
						selectedBlockClientId &&
						selectedBlockClientId !== postContentClientId &&
						getBlockParents( selectedBlockClientId ).includes(
							postContentClientId
						)
					) {
						return EMPTY_INSERTION_POINT;
					}

					// Otherwise (no selection, or Post Content itself
					// is selected), insert at the end of Post Content.
					return {
						rootClientId: postContentClientId,
						insertionIndex:
							getBlockOrder( postContentClientId ).length,
						filterValue: undefined,
					};
				}
			}

			return EMPTY_INSERTION_POINT;
		},
		( state ) => {
			const {
				getBlocksByName,
				getSelectedBlockClientId,
				getBlockParents,
				getBlockOrder,
			} = select( blockEditorStore );
			const [ postContentClientId ] =
				getBlocksByName( 'core/post-content' );
			const selectedBlockClientId = getSelectedBlockClientId();
			return [
				state.blockInserterPanel,
				getRenderingMode( state ),
				postContentClientId,
				selectedBlockClientId,
				selectedBlockClientId
					? getBlockParents( selectedBlockClientId )
					: undefined,
				postContentClientId
					? getBlockOrder( postContentClientId ).length
					: undefined,
			];
		}
	)
);

export function getListViewToggleRef( state: EditorState ) {
	return state.listViewToggleRef;
}
export function getInserterSidebarToggleRef( state: EditorState ) {
	return state.inserterSidebarToggleRef;
}
const CARD_ICONS: Record< string, typeof layout > = {
	wp_block: symbol,
	wp_navigation: navigation,
	page: pageIcon,
	post: verse,
};

export const getPostIcon = createRegistrySelector(
	( select ) =>
		(
			_state: EditorState,
			postType: string,
			options: { area?: string }
		) => {
			if (
				postType === 'wp_template_part' ||
				postType === 'wp_template'
			) {
				const templateAreas =
					(
						select( coreStore ).getCurrentTheme() as
							| {
									default_template_part_areas?: Array< {
										area?: string;
										icon?: string;
									} >;
							  }
							| undefined
					 )?.default_template_part_areas || [];

				const areaData = templateAreas.find(
					( item ) => options.area === item.area
				);

				if ( areaData?.icon ) {
					return getTemplatePartIcon( areaData.icon );
				}

				return layout;
			}
			if ( CARD_ICONS[ postType ] ) {
				return CARD_ICONS[ postType ];
			}
			const postTypeEntity = select( coreStore ).getPostType(
				postType
			) as { icon?: string } | undefined;
			// `icon` is the `menu_icon` property of a post type. We
			// only handle `dashicons` for now, even if the `menu_icon`
			// also supports urls and svg as values.
			if (
				typeof postTypeEntity?.icon === 'string' &&
				postTypeEntity.icon.startsWith( 'dashicons-' )
			) {
				return postTypeEntity.icon.slice( 10 );
			}
			return pageIcon;
		}
);

type TailArgs< F > = F extends ( first: never, ...rest: infer R ) => unknown
	? R
	: never;

export function isEntityReady(
	state: EditorState,
	...args: TailArgs< typeof _isEntityReady >
) {
	return _isEntityReady( state.dataviews, ...args );
}

export function getEntityFields(
	state: EditorState,
	...args: TailArgs< typeof _getEntityFields >
) {
	return _getEntityFields( state.dataviews, ...args );
}

/**
 * Similar to getBlocksByName in `@wordpress/block-editor`, but only returns the top-most
 * blocks that aren't descendants of the query block.
 *
 * @param state      Global application state.
 * @param blockNames Block names of the blocks to retrieve.
 *
 * @return Block client IDs.
 */
export const getPostBlocksByName = createRegistrySelector( ( select ) =>
	createSelector(
		( _state: EditorState, blockNames: string | string[] ) => {
			blockNames = Array.isArray( blockNames )
				? blockNames
				: [ blockNames ];
			const { getBlocksByName, getBlockParents, getBlockName } =
				select( blockEditorStore );
			return getBlocksByName( blockNames ).filter( ( clientId ) =>
				getBlockParents( clientId ).every( ( parentClientId ) => {
					const parentBlockName = getBlockName( parentClientId );
					return (
						// Ignore descendents of the query block.
						parentBlockName !== 'core/query' &&
						// Enable only the top-most block.
						! blockNames.includes( parentBlockName! )
					);
				} )
			);
		},
		( _state: EditorState, blockNames: string | string[] ) => {
			blockNames = Array.isArray( blockNames )
				? blockNames
				: [ blockNames ];
			const { getBlocksByName, getBlockParents } =
				select( blockEditorStore );
			const clientIds = getBlocksByName( blockNames );
			const parentsOfClientIds = clientIds.map( ( id ) =>
				getBlockParents( id )
			);
			return [ clientIds, ...parentsOfClientIds ];
		}
	)
);

/**
 * Returns the default rendering mode for a post type by user preference or post type configuration.
 *
 * @param state    Global application state.
 * @param postType The post type.
 *
 * @return The default rendering mode. Returns `undefined` while resolving value.
 */
export const getDefaultRenderingMode = createRegistrySelector(
	( select ) => ( state: EditorState, postType: string ) => {
		const { getPostType, getCurrentTheme, hasFinishedResolution } =
			select( coreStore );

		// This needs to be called before `hasFinishedResolution`.
		// eslint-disable-next-line @wordpress/no-unused-vars-before-return
		const currentTheme = getCurrentTheme();
		// eslint-disable-next-line @wordpress/no-unused-vars-before-return
		const postTypeEntity = getPostType( postType );

		// Wait for the post type and theme resolution.
		if (
			! hasFinishedResolution( 'getPostType', [ postType ] ) ||
			! hasFinishedResolution( 'getCurrentTheme' )
		) {
			return undefined;
		}

		const theme = currentTheme?.stylesheet;
		const defaultModePreference = select( preferencesStore ).get(
			'core',
			'renderingModes'
		)?.[ theme ]?.[ postType ];

		if ( RENDERING_MODES.includes( defaultModePreference ) ) {
			return defaultModePreference;
		}

		const postTypeDefaultMode = Array.isArray(
			postTypeEntity?.supports?.editor
		)
			? postTypeEntity.supports.editor.find(
					( features ) => 'default-mode' in features
				)?.[ 'default-mode' ]
			: undefined;

		if ( RENDERING_MODES.includes( postTypeDefaultMode ) ) {
			return postTypeDefaultMode;
		}

		const settingsDefaultMode =
			getEditorSettings( state ).defaultRenderingMode;

		if ( RENDERING_MODES.includes( settingsDefaultMode ) ) {
			return settingsDefaultMode;
		}

		return 'post-only';
	}
);

/**
 * Get the current global styles navigation path.
 *
 * @param state Global application state.
 * @return The current styles path.
 */
export function getStylesPath( state: EditorState ): string {
	return state.stylesPath ?? '/';
}

/**
 * Get whether the stylebook is currently visible.
 *
 * @param state Global application state.
 * @return Whether the stylebook is visible.
 */
export function getShowStylebook( state: EditorState ): boolean {
	return state.showStylebook ?? false;
}

/**
 * Get the canvas width.
 *
 * @param state Global application state.
 * @return The canvas width in pixels.
 */
export const getCanvasWidth = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		// Return undefined while zoomed out to disable canvas resizing.
		if ( unlock( select( blockEditorStore ) ).isZoomOut() ) {
			return undefined;
		}
		return state.canvasWidth;
	}
);

/**
 * Get the calculated canvas height published by the visual editor.
 *
 * @param state Global application state.
 * @return Canvas height in pixels, or undefined when unconstrained or zoomed out.
 */
export const getCanvasHeight = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		if ( unlock( select( blockEditorStore ) ).isZoomOut() ) {
			return undefined;
		}
		return state.canvasHeight;
	}
);

/**
 * Get the measured canvas width, independently of the requested width.
 *
 * @param state Global application state.
 * @return Rendered canvas width in pixels.
 */
export function getPhysicalCanvasWidth(
	state: EditorState
): number | undefined {
	return state.physicalCanvasWidth;
}

/**
 * Returns the current revisions page number.
 *
 * @param state Global application state.
 * @return The page number.
 */
export function getRevisionPage( state: EditorState ): number {
	return state.revisionPage;
}

/**
 * Builds the query object for fetching a page of revisions.
 *
 * @param revisionKey The entity's revision key.
 * @param page        The 1-based page number (page 1 = newest).
 * @return Query object for getRevisions.
 */
export function buildRevisionsPageQuery( revisionKey: string, page: number ) {
	return {
		per_page: REVISIONS_PER_PAGE,
		page,
		context: 'edit',
		orderby: 'date',
		order: 'desc',
		_fields: [
			...new Set( [
				'id',
				'date',
				'modified',
				'author',
				'slug',
				'meta',
				'title',
				'excerpt',
				// Not the whole field: `content.rendered` would blow up the
				// payload of a page of revisions.
				'content.raw',
				revisionKey,
			] ),
		].join(),
	};
}

const REVISIONS_PER_PAGE = 100;

export function getRevisionsPerPage() {
	return REVISIONS_PER_PAGE;
}

/**
 * Returns revisions for the given page number.
 *
 * @param {Object} state Global application state.
 * @param {number} page  The 1-based page number (page 1 = newest).
 * @return {Array|null} The revisions array, or null if not yet loaded.
 */
export const getPageRevisions = createRegistrySelector(
	( select ) => ( state: EditorState, page: number ) => {
		if ( ! page ) {
			return null;
		}

		const { type: postType, id: postId } = getCurrentPost( state );
		if ( ! postType || ! postId ) {
			return null;
		}

		const entityConfig = select( coreStore ).getEntityConfig(
			'postType',
			postType
		);
		const revisionKey = entityConfig?.revisionKey || 'id';

		return select( coreStore ).getRevisions(
			'postType',
			postType,
			postId,
			buildRevisionsPageQuery( revisionKey, page )
		);
	}
);

/**
 * Returns whether the editor is in revisions preview mode.
 *
 * @param state Global application state.
 * @return Whether revisions mode is active.
 */
export function isRevisionsMode( state: EditorState ): boolean {
	return state.revisionId !== null || state.browserBackup !== null;
}

/**
 * Returns whether the revision diff highlighting is shown.
 *
 * @param state Global application state.
 * @return Whether revision diff is being shown.
 */
export function isShowingRevisionDiff( state: EditorState ): boolean {
	return state.showRevisionDiff;
}

/**
 * Returns the current revision ID in revisions mode.
 *
 * @param state Global application state.
 * @return The revision ID, or null if not in revisions mode.
 */
export function getCurrentRevisionId( state: EditorState ): number | null {
	return state.revisionId;
}

/**
 * Returns whether the revisions view shows the backup kept in the browser.
 *
 * @param state Global application state.
 * @return Whether the browser backup is shown.
 */
export function isViewingBrowserBackup( state: EditorState ): boolean {
	return state.browserBackup !== null;
}

/**
 * Returns the browser backup shown in the revisions view, shaped like a
 * revision.
 *
 * @param state Global application state.
 * @return The backup, or null when it isn't shown.
 */
export function getBrowserBackup( state: EditorState ) {
	return state.browserBackup;
}

/**
 * Returns the current revision object in revisions mode.
 *
 * @param state Global application state.
 * @return The revision object, null if loading, or undefined if not in revisions mode.
 */
export const getCurrentRevision = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const revisionId = getCurrentRevisionId( state );
		if ( ! revisionId ) {
			return undefined;
		}

		const page = getRevisionPage( state );
		if ( ! page ) {
			return null;
		}

		const { type: postType, id: postId } = getCurrentPost( state );
		const entityConfig = select( coreStore ).getEntityConfig(
			'postType',
			postType as string
		);
		const revisionKey = entityConfig?.revisionKey || 'id';
		const revisions = select( coreStore ).getRevisions(
			'postType',
			postType as string,
			postId as string | number,
			buildRevisionsPageQuery( revisionKey, page )
		);
		if ( ! revisions ) {
			return null;
		}
		const revision = revisions.find(
			( record ) =>
				( record as Record< string, unknown > )[ revisionKey ] ===
				revisionId
		);
		if ( revision ) {
			return revision;
		}

		// When revisions are disabled, autosaves are missing from the collection
		// but still available through the individual endpoint.
		return (
			select( coreStore ).getRevision(
				'postType',
				postType as string,
				postId as string | number,
				revisionId,
				{ context: 'edit' }
			) ?? null
		);
	}
);

/**
 * Returns the currently selected note ID.
 *
 * @param state Global application state.
 *
 * @return The selected note ID, 'new' for the new note form, or undefined if none.
 */
export function getSelectedNote( state: EditorState ) {
	return state.selectedNote?.noteId;
}

/**
 * Returns whether the selected note should be focused.
 *
 * @param state Global application state.
 *
 * @return Whether the selected note should be focused.
 */
export function isNoteFocused( state: EditorState ): boolean {
	return !! state.selectedNote?.options?.focus;
}

/**
 * Returns whether a welcome guide is on screen.
 *
 * @param state Global application state.
 *
 * @return Whether a welcome guide is on screen.
 */
export function isWelcomeGuideOpen( state: EditorState ): boolean {
	return state.openWelcomeGuides > 0;
}

/**
 * Returns the previous revision (the one before the current revision).
 * Used for diffing between revisions.
 *
 * @param state Global application state.
 * @return The previous revision object, null if loading or no previous revision, or undefined if not in revisions mode.
 */
export const getPreviousRevision = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const currentRevisionId = getCurrentRevisionId( state );
		if ( ! currentRevisionId ) {
			return undefined;
		}

		const page = getRevisionPage( state );
		if ( ! page ) {
			return null;
		}

		const { type: postType, id: postId } = getCurrentPost( state );
		const entityConfig = select( coreStore ).getEntityConfig(
			'postType',
			postType as string
		);
		const revisionKey = entityConfig?.revisionKey || 'id';
		const query = buildRevisionsPageQuery( revisionKey, page );
		const revisions = select( coreStore ).getRevisions(
			'postType',
			postType as string,
			postId as string | number,
			query
		);
		if ( ! revisions ) {
			return null;
		}

		// Find current revision index.
		const currentIndex = revisions.findIndex(
			( r ) =>
				( r as Record< string, unknown > )[ revisionKey ] ===
				currentRevisionId
		);

		// Return the previous revision (older one) if it exists.
		if ( currentIndex >= 0 && currentIndex < revisions.length - 1 ) {
			return revisions[ currentIndex + 1 ];
		}

		// At page boundary: fetch the first revision from the next page.
		const totalRevisions = getCurrentPostRevisionsCount( state );
		const totalPages = Math.ceil( totalRevisions / query.per_page ) || 1;
		if ( currentIndex === revisions.length - 1 && page < totalPages ) {
			const nextPageRevisions = select( coreStore ).getRevisions(
				'postType',
				postType as string,
				postId as string | number,
				buildRevisionsPageQuery( revisionKey, page + 1 )
			);
			return nextPageRevisions?.[ 0 ] ?? null;
		}

		return null;
	}
);

/**
 * Returns what the revisions view shows: the browser backup, or the current
 * revision.
 *
 * @param state Global application state.
 * @return The shown version, shaped like a revision.
 */
export const getShownVersion = createRegistrySelector(
	( select ) => ( state: EditorState ) =>
		state.browserBackup ??
		unlock( select( STORE_NAME ) ).getCurrentRevision()
);

/**
 * Returns what the revisions view compares the shown version with. The
 * browser backup is compared with the editor's content, which restoring it
 * replaces. A revision is compared with the previous revision.
 *
 * @param state Global application state.
 * @return The compared version, shaped like a revision.
 */
export const getComparedVersion = createRegistrySelector( ( select ) =>
	createSelector(
		( state: EditorState ) => {
			const editor = unlock( select( STORE_NAME ) );
			if ( ! state.browserBackup ) {
				return editor.getPreviousRevision();
			}
			return {
				title: { raw: editor.getEditedPostAttribute( 'title' ) },
				content: { raw: editor.getEditedPostContent() },
				excerpt: { raw: editor.getEditedPostAttribute( 'excerpt' ) },
			};
		},
		( state: EditorState ) => {
			const editor = unlock( select( STORE_NAME ) );
			return state.browserBackup
				? [
						state.browserBackup,
						editor.getEditedPostAttribute( 'title' ),
						editor.getEditedPostContent(),
						editor.getEditedPostAttribute( 'excerpt' ),
					]
				: [ state.browserBackup, editor.getPreviousRevision() ];
		}
	)
);

/**
 * Returns whether the collaboration is enabled for the current post.
 *
 * @return {boolean} Whether collaboration is enabled.
 */
export const isCollaborationEnabledForCurrentPost = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		// Return early, if collaboration is not supported.
		if ( ! unlock( select( coreStore ) ).isCollaborationSupported() ) {
			return false;
		}

		const currentPostType = getCurrentPostType( state );
		const currentPostId = getCurrentPostId( state );
		const entityConfig = select( coreStore ).getEntityConfig(
			'postType',
			currentPostType as string
		);
		const syncConfig = entityConfig?.syncConfig;

		return Boolean(
			syncConfig &&
			syncConfig.supportsPersistence &&
			window.__experimentalEnableRealTimeCollaboration &&
			false !==
				syncConfig.shouldSync?.(
					`postType/${ currentPostType }`,
					currentPostId
				)
		);
	}
);

/**
 * Returns the post ID that notes on the current post should be attached to, or
 * `undefined` when notes cannot be attached at all.
 *
 * Notes are stored as comments, so they need a numeric `comment_post_ID`. Posts
 * and pages expose one directly. Templates and template parts are served by the
 * templates REST controller, whose record ID is a `theme//slug` string; their
 * numeric post ID lives in `wp_id`, and is only non-zero once the template has
 * been saved to the database. A pristine, theme-provided template has no post
 * to attach a note to, so this returns `undefined` and the Notes UI stays
 * hidden. Under the template activation experiment templates are served by the
 * posts controller and already have numeric IDs, so they take the first branch.
 *
 * @param state Global application state.
 *
 * @return Post ID to attach notes to, if there is one.
 */
export function getNotesPostId( state: EditorState ): number | undefined {
	const postId = getCurrentPostId( state );

	if ( typeof postId === 'number' && postId > 0 ) {
		return postId;
	}

	const postType = getCurrentPostType( state );

	if ( postType === 'wp_template' || postType === 'wp_template_part' ) {
		const wpId = getCurrentPostAttribute( state, 'wp_id' );

		if ( typeof wpId === 'number' && wpId > 0 ) {
			return wpId;
		}
	}

	return undefined;
}
