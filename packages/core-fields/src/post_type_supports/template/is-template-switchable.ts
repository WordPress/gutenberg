import { store as coreStore } from '@wordpress/core-data';
import type { WpTemplate } from '@wordpress/core-data';
import type { select as selectFn } from '@wordpress/data';
import { unlock } from '../../lock-unlock';

/**
 * Whether the template of a post can be switched: the posts page, and the
 * front page when a `front-page` block template takes precedence over the
 * selected template, are assigned a template by the reading settings rather
 * than by this field.
 *
 * @param select   The `select` function of a registry.
 * @param postType The post type.
 * @param postId   The post id.
 * @return Whether the template can be switched.
 */
export function isTemplateSwitchable(
	select: typeof selectFn,
	postType: string,
	postId: number | string
): boolean {
	const { getHomePage, getPostsPageId } = unlock( select( coreStore ) );
	const singlePostId = String( postId );
	const isPostsPage = getPostsPageId() === singlePostId;
	if ( isPostsPage ) {
		return false;
	}

	const isFrontPage =
		postType === 'page' && getHomePage()?.postId === singlePostId;
	if ( ! isFrontPage ) {
		return true;
	}

	// A `front-page` template takes precedence over the selected one. Look for
	// it in the list: `getDefaultTemplateId` falls back to `home` and `index`.
	const templates = select( coreStore ).getEntityRecords< WpTemplate >(
		'postType',
		'wp_template',
		{ per_page: -1 }
	);
	return ! templates?.some( ( { slug } ) => slug === 'front-page' );
}
