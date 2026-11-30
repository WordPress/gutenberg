import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import type { PostWithParent } from './types';

/**
 * The title of a post, with its id as the fallback.
 *
 * @param post The post.
 * @return The decoded title of the post, or its id when it has none.
 */
export function getTitleWithFallbackName( post: PostWithParent ) {
	return typeof post.title === 'object' &&
		'rendered' in post.title &&
		post.title.rendered
		? decodeEntities( post.title.rendered )
		: sprintf(
				/* translators: %d: Post ID. */
				__( '#%d (no title)' ),
				post?.id
			);
}
