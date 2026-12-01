import { store as coreStore } from '@wordpress/core-data';
import type { WpTemplate } from '@wordpress/core-data';
import type { select as selectFn } from '@wordpress/data';
import { unlock } from '../../lock-unlock';

/**
 * Whether the template of a post can be switched. It can't for the posts
 * page, which always renders with the `home` template, nor for the front page
 * when the theme has a `front-page` template, which then always takes
 * precedence. Without a `front-page` template, the front page resolves its
 * template like any other page, so the template assigned to it is used.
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
	if ( getPostsPageId() === singlePostId ) {
		return false;
	}
	const isFrontPage =
		postType === 'page' && getHomePage()?.postId === singlePostId;
	if ( ! isFrontPage ) {
		return true;
	}
	const templates = select( coreStore ).getEntityRecords< WpTemplate >(
		'postType',
		'wp_template',
		{ per_page: -1 }
	);
	return ! templates?.some( ( template ) => template.slug === 'front-page' );
}
