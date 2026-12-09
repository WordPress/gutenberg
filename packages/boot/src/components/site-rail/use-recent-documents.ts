import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '@wordpress/editor';
import { useMemo } from '@wordpress/element';
import { store as bootStore } from '../../store';
import { MAX_DOCUMENTS, listRecentDocuments } from './recent-documents';
import type { RecentDocument } from './recent-documents';

/**
 * Post types whose endpoint can return the most recently modified first.
 */
const SORTABLE_QUERY = {
	orderby: 'modified',
	order: 'desc',
	per_page: MAX_DOCUMENTS,
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
	_fields: 'id,type,title,modified',
};

/**
 * Templates and template parts can't be sorted or limited by their endpoint,
 * so they are read whole, as the rail's own views read them, and sorted
 * afterwards.
 */
const TEMPLATE_QUERY = { per_page: -1 };

/**
 * The documents the rail offers to jump back into: the one that is open,
 * then the most recently modified pages, posts, patterns, menus, templates
 * and template parts on the site, whoever edited them.
 *
 * Nothing is recorded to build the list. It reads the modified date every
 * document already has.
 *
 * @return The documents, the open one first.
 */
export function useRecentDocuments(): RecentDocument[] {
	// Each value is one the stores hand back unchanged until its data
	// changes, so the list below is only rebuilt when it has to be.
	const {
		pages,
		posts,
		patterns,
		menus,
		templates,
		templateParts,
		currentPostType,
		currentPostId,
		currentRecord,
	} = useSelect( ( select ) => {
		const { getEntityRecords, getEditedEntityRecord } = select( coreStore );
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const postType = getCurrentPostType();
		const postId = getCurrentPostId();
		const read = ( type: string, query: Record< string, unknown > ) =>
			getEntityRecords( 'postType', type, query ) as unknown;

		return {
			pages: read( 'page', SORTABLE_QUERY ),
			posts: read( 'post', SORTABLE_QUERY ),
			patterns: read( 'wp_block', SORTABLE_QUERY ),
			menus: read( 'wp_navigation', SORTABLE_QUERY ),
			templates: read( 'wp_template', TEMPLATE_QUERY ),
			templateParts: read( 'wp_template_part', TEMPLATE_QUERY ),
			currentPostType: postType,
			currentPostId: postId,
			currentRecord:
				postType && postId
					? ( getEditedEntityRecord(
							'postType',
							postType,
							postId
						) as unknown )
					: undefined,
		};
	}, [] );
	// Links are registered once, before the page renders.
	const { getEntityLink } = useSelect( bootStore );

	return useMemo(
		() =>
			listRecentDocuments( {
				records: {
					page: pages,
					post: posts,
					wp_block: patterns,
					wp_navigation: menus,
					wp_template: templates,
					wp_template_part: templateParts,
				},
				current:
					currentPostType && currentPostId
						? {
								postType: currentPostType,
								id: currentPostId,
								record: currentRecord,
							}
						: undefined,
				getLink: getEntityLink,
			} ),
		[
			pages,
			posts,
			patterns,
			menus,
			templates,
			templateParts,
			currentPostType,
			currentPostId,
			currentRecord,
			getEntityLink,
		]
	);
}
