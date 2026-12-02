import { __ } from '@wordpress/i18n';
import type { DynamicContentSource, DynamicSourceDescriptor } from './types';

/**
 * Source discriminator for "images attached to the post" — the only dynamic
 * source implemented so far. Kept as a named constant since it's referenced from
 * several call sites (the query builder, the descriptor, and the entry points
 * that switch a gallery into dynamic mode).
 */
export const ATTACHED_MEDIA = 'core/attached-media';

/**
 * Source discriminator for "images in a media folder". Unlike
 * `core/attached-media` this source is not relative to the rendered post — its
 * folder is named outright in `args.folderId` — so it resolves anywhere,
 * including in templates and patterns.
 *
 * Only meaningful while the media folders experiment is on; without it the
 * `wp_media_folder` taxonomy isn't registered, so the source resolves to nothing
 * on both sides and the gallery renders empty.
 */
export const MEDIA_FOLDER = 'core/media-folder';

/**
 * The media folders taxonomy's REST base, which names the `/wp/v2/media`
 * collection parameter used to filter attachments by folder.
 */
export const MEDIA_FOLDER_REST_BASE = 'media-folders';

/**
 * Default ordering for a dynamic source. `menu_order` (the manual media-library
 * order) is intentionally not used: it isn't a valid `orderby` value on the
 * media REST endpoint, so the editor preview couldn't reproduce it. Both the
 * editor query and the server resolver default to the same REST-supported order
 * so the preview matches the frontend.
 */
export const DEFAULT_ORDERBY = 'date';
export const DEFAULT_ORDER = 'desc';

/**
 * Per-source copy, keyed by the `source` discriminator in a gallery's
 * `dynamicContent`. Adding a dynamic source means adding an entry here; the
 * editor components read these strings instead of hardcoding source-specific
 * wording. The fields also map onto a future "Choose source" control: `title`
 * becomes an option label, `description` its help text, and `emptyMessage` the
 * canvas preview when the source resolves to nothing.
 */
const DYNAMIC_SOURCES: Record< string, DynamicSourceDescriptor > = {
	[ ATTACHED_MEDIA ]: {
		// Short label for the entry affordance / source chooser. Mirrors the
		// "Attached images" media inserter category name.
		title: __( 'Use attached images' ),
		// Help text shown beneath the Source controls.
		description: __( 'Images attached to the post.' ),
		// Empty-state copy for the canvas preview.
		emptyMessage: __( 'Images attached to the post will appear here.' ),
		// This source is relative to the post being rendered, so it can only be
		// offered where there will be one. A source without this flag resolves
		// anywhere, including template parts and patterns.
		requiresPost: true,
	},
	[ MEDIA_FOLDER ]: {
		// Mirrors the folder categories in the media inserter, which is where a
		// folder's images are put together in the first place.
		title: __( 'Use a folder' ),
		description: __( 'Images in a media folder.' ),
		emptyMessage: __( 'Images in the selected folder will appear here.' ),
		// Copy for the source's own configuration, which the Source panel renders
		// alongside the shared ordering control.
		selectFolderLabel: __( 'Folder' ),
		noFolderMessage: __( 'Select a folder to display its images.' ),
		// Media folders are experimental: without the experiment the taxonomy
		// isn't registered, so there is nothing to point a gallery at and the
		// source isn't offered.
		isAvailable: () =>
			!! (
				window as Window & {
					__experimentalMediaFolders?: boolean;
				}
			 ).__experimentalMediaFolders,
	},
};

/**
 * Returns the descriptor for a dynamic source, or `undefined` for an unknown or
 * not-yet-implemented source.
 *
 * @param source The `dynamicContent.source` discriminator.
 * @return The source descriptor (`title`, `description`, `emptyMessage`).
 */
export function getDynamicSource(
	source?: string | null
): DynamicSourceDescriptor | undefined {
	return DYNAMIC_SOURCES[ source! ];
}

/**
 * Returns every dynamic source as `[ name, descriptor ]` pairs, for building the
 * "Source" chooser. Order here is the order they are offered in.
 *
 * @return {Array<[string, Object]>} The source entries.
 */
export function getDynamicSources() {
	return Object.entries( DYNAMIC_SOURCES );
}

/**
 * Upper bound on the number of images a dynamic source resolves, until the
 * gallery supports pagination. Kept in sync with the `posts_per_page` cap in
 * `block_core_gallery_resolve_dynamic_source()`.
 */
export const MAX_IMAGES = 100;

/**
 * Maps a gallery's `dynamicContent` attribute to a query for the `attachment`
 * entity (i.e. `/wp/v2/media` collection params), used to resolve the source to
 * a list of media in the editor.
 *
 * The `source` key is the dispatch discriminator and `args` holds the
 * source's parameters. This `{ source, args }` shape mirrors the Block
 * Bindings metadata shape (`metadata.bindings.<key> = { source, args }`) so
 * dynamic mode can migrate to an `innerBlocks` binding with minimal change.
 * `args` keys are camelCase (the block-attribute convention, as used by the
 * Query block's `query` attribute); each source's resolver maps them to the
 * REST/transport names it needs. `core/attached-media` is a context-relative anchor
 * resolved here to the REST `parent` param. The server-side counterpart is
 * `block_core_gallery_resolve_dynamic_source()` in `index.php`.
 *
 * @param dynamicContent The gallery's `dynamicContent` attribute.
 * @param context        Resolution context.
 * @param context.postId The current post ID.
 * @return A `getEntityRecords` query, or `null` when the source
 *         cannot be resolved (unknown source or missing context).
 */
export function getSourceQuery(
	dynamicContent: DynamicContentSource | undefined,
	{ postId }: { postId?: number }
) {
	const { source, args = {} } = dynamicContent ?? {};

	// Query params shared by every source. Unexpected `args` values (only
	// reachable via hand-edited markup) are coerced back to the defaults —
	// mirroring the server resolver's allow list — so the editor preview stays in
	// step with the frontend instead of issuing an invalid REST query.
	const baseQuery = {
		per_page: MAX_IMAGES,
		// The gallery only accepts images, so constrain the source to image
		// media (matching the server resolver). This keeps the editor preview in
		// step with the rendered output for sources that also match other media.
		media_type: 'image',
		// Map the camelCase `args` to the REST-named media collection params.
		orderby:
			args.orderBy === 'date' || args.orderBy === 'title'
				? args.orderBy
				: DEFAULT_ORDERBY,
		order:
			args.order === 'asc' || args.order === 'desc'
				? args.order
				: DEFAULT_ORDER,
	};

	switch ( source ) {
		case ATTACHED_MEDIA:
			if ( ! postId ) {
				return null;
			}
			return { ...baseQuery, parent: postId };

		case MEDIA_FOLDER: {
			// A folder gallery that hasn't been pointed at a folder yet: return
			// no query rather than one matching every image, so the block shows
			// its empty state instead of the whole media library.
			const folderId = Number( args.folderId );
			if ( ! Number.isInteger( folderId ) || folderId <= 0 ) {
				return null;
			}
			return {
				...baseQuery,
				[ MEDIA_FOLDER_REST_BASE ]: [ folderId ],
			};
		}
	}

	// Unknown or not-yet-implemented source.
	return null;
}
