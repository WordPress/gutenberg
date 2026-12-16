import type { ReactNode, ComponentType } from 'react';

/**
 * Icon type supporting multiple formats:
 * - Dashicon strings (e.g., "dashicons-admin-generic")
 * - JSX elements
 * - SVG icons from `@wordpress/icons`
 * - Data URLs for images
 */
export type IconType = string | React.JSX.Element | ReactNode;

export interface MenuItem {
	id: string;
	label: string;
	to: string;
	icon?: IconType;
	parent?: string;
	parent_type?: 'drilldown' | 'dropdown';
}

/**
 * Route surfaces exported from content_module.
 * Stage is required, inspector is optional.
 */
export interface RouteSurfaces {
	stage?: ComponentType;
	inspector?: ComponentType;
}

/**
 * Route loader context containing params and search.
 */
export interface RouteLoaderContext {
	params: Record< string, string >;
	search: Record< string, unknown >;
}

/**
 * Canvas data returned by route's canvas function.
 */
export interface CanvasData {
	/**
	 * Post type to render in the canvas.
	 */
	postType: string;

	/**
	 * Post ID to render in the canvas.
	 */
	postId: string;

	/**
	 * Indicates if the canvas is in preview mode.
	 */
	isPreview?: boolean;

	/**
	 * The rendering mode the canvas stays in, for routes that show the site
	 * rather than one piece of content. Resolved from the post type and the
	 * user's preference when omitted.
	 */
	renderingMode?: 'post-only' | 'template-locked';
}

/**
 * The routes an entity of a given post type is edited and listed at.
 *
 * Registered by the application rather than known here, so the shell holds no
 * knowledge of any particular page's URLs.
 */
export interface EntityLinks {
	/**
	 * Path the entities of this post type are listed at.
	 */
	list?: string;

	/**
	 * Path an entity of this post type is edited at. `{id}` is replaced with
	 * the encoded entity ID.
	 */
	edit?: string;
}

/**
 * Route lifecycle configuration exported from route_module.
 * The module should export a named `route` object with these optional functions.
 */
export interface RouteConfig {
	/**
	 * Pre-navigation hook for authentication, validation, or redirects.
	 * Called before the route is loaded.
	 */
	beforeLoad?: ( context: RouteLoaderContext ) => void | Promise< void >;

	/**
	 * Data preloading function.
	 * Called when the route is being loaded.
	 */
	loader?: ( context: RouteLoaderContext ) => Promise< unknown >;

	/**
	 * Function that returns canvas data for rendering.
	 * - Returns CanvasData to use default editor canvas
	 * - Returns null to use custom canvas component from content_module
	 * - Returns undefined to show no canvas
	 */
	canvas?: (
		context: RouteLoaderContext
	) => Promise< CanvasData | null | undefined >;

	/**
	 * Function that determines whether to show the inspector panel.
	 * When not defined, defaults to true (always show inspector if component exists).
	 * When it returns false, the inspector is hidden even if an inspector component is exported.
	 *
	 * @example
	 * ```tsx
	 * export const route = {
	 *   inspector: ({ search }) => {
	 *     // Only show inspector when items are selected
	 *     return search.selectedIds?.length > 0;
	 *   },
	 * };
	 * ```
	 */
	inspector?: ( context: RouteLoaderContext ) => boolean | Promise< boolean >;

	/**
	 * Function that determines whether to show the stage.
	 * When not defined, defaults to true (always show stage if component exists).
	 * When it returns false, the stage is hidden even if a stage component is
	 * exported, leaving the canvas to fill the surfaces area.
	 *
	 * @example
	 * ```tsx
	 * export const route = {
	 *   stage: async () => {
	 *     // Only show the stage when there is something to edit
	 *     const theme = await resolveSelect( coreStore ).getCurrentTheme();
	 *     return !! theme?.is_block_theme;
	 *   },
	 * };
	 * ```
	 */
	stage?: ( context: RouteLoaderContext ) => boolean | Promise< boolean >;

	/**
	 * Function that returns the document title for the route.
	 * The returned title will be formatted as: "{title} ‹ {siteTitle} — WordPress"
	 * and announced to screen readers for accessibility.
	 *
	 * @param context Route context with params and search
	 * @return The document title string or a Promise resolving to a string
	 *
	 * @example
	 * ```tsx
	 * export const route = {
	 *   title: async ({ params }) => {
	 *     const post = await resolveSelect(coreStore).getEntityRecord(
	 *       'postType',
	 *       params.type,
	 *       params.id
	 *     );
	 *     return post?.title?.rendered || 'Edit Post';
	 *   },
	 * };
	 * ```
	 */
	title?: ( context: RouteLoaderContext ) => string | Promise< string >;
}

/**
 * Route configuration interface.
 * Routes specify content_module for surfaces and optionally route_module for lifecycle functions.
 */
export interface Route {
	/**
	 * Route path (e.g., "/post-edit/$postId")
	 */
	path: string;

	/**
	 * Module path for lazy loading the route's surfaces.
	 * The module can export:
	 * - stage?: Main content component (ComponentType)
	 * - inspector?: Sidebar component (ComponentType)
	 * - canvas?: Custom canvas component (ComponentType)
	 * This enables code splitting for better performance.
	 */
	content_module?: string;

	/**
	 * Module path for route lifecycle functions.
	 * The module should export a named `route` object implementing RouteConfig.
	 * @see RouteConfig for available lifecycle functions.
	 */
	route_module?: string;
}

/**
 * A view in the editor's rail, shown in the panel beside it when its icon is
 * pressed.
 *
 * Registering any view swaps the navigation sidebar for the rail, which the
 * editor on the canvas shows below its header.
 */
export interface View {
	/**
	 * Unique identifier.
	 */
	id: string;

	/**
	 * Name of the view, used for its rail icon and its panel heading.
	 */
	label: string;

	/**
	 * Icon shown in the rail. Must be an icon from `@wordpress/icons`.
	 */
	icon: React.JSX.Element;

	/**
	 * The view's content, rendered in the panel.
	 */
	component: ComponentType;

	/**
	 * Buttons of the view's own, such as one for adding an item, rendered at
	 * the end of its panel's header.
	 */
	actions?: ComponentType;

	/**
	 * Position in the rail, lowest first. Views without one follow, in the
	 * order they were registered.
	 */
	order?: number;
}

export interface State {
	views: Record< string, View >;
	/**
	 * The documents edited on this visit, the latest to join first, after
	 * the ones the site edited most recently before it. A document keeps
	 * its place once it is listed.
	 */
	documentHistory: DocumentHistory;
	/**
	 * The rail view open in the panel beside it, if any.
	 */
	openViewId: string | null;
	menuItems: Record< string, MenuItem >;
	routes: Route[];
	dashboardLink?: string;
	entityLinks: Record< string, EntityLinks >;
}

/**
 * A document, by what identifies its entity record.
 */
export interface DocumentReference {
	postType: string;
	id: string | number;
}

export interface DocumentHistory {
	documents: DocumentReference[];
	/**
	 * Whether the documents the site edited most recently have been added.
	 * They are read once, so the list doesn't reorder as documents are saved.
	 */
	isSeeded: boolean;
}
