import { store as coreStore } from '@wordpress/core-data';
import type { select as selectFn } from '@wordpress/data';
import { unlock } from '../../lock-unlock';

/**
 * Whether the template of a post can be switched: the posts page, and the
 * front page when a `front-page` block template takes precedence over the
 * selected template, are assigned a template by the reading settings rather
 * than by this field. A classic theme has no block templates, so the selected
 * page template is what renders the front page.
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
	const hasFrontPageTemplate =
		!! select( coreStore ).getCurrentTheme()?.is_block_theme &&
		!! select( coreStore ).getDefaultTemplateId( { slug: 'front-page' } );
	const isFrontPage =
		hasFrontPageTemplate &&
		postType === 'page' &&
		getHomePage()?.postId === singlePostId;

	return ! isPostsPage && ! isFrontPage;
}
