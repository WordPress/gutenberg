import { useSelect } from '@wordpress/data';
import { store as coreStore, type UnstableBase } from '@wordpress/core-data';
import { getPostViewTarget } from './post-view-target';

/**
 * Returns the target for a front-end link to a post. See `getPostViewTarget`.
 *
 * The site's home URL comes from the REST index, which every role can read and
 * the editor preloads, rather than from site settings, which need
 * `manage_options`.
 *
 * @param postId The ID of the post being viewed.
 * @param url    The front-end URL the link points to.
 *
 * @return The window name to reuse, or `_blank`.
 */
export default function usePostViewTarget(
	postId: number | string | undefined,
	url: string | undefined
): string {
	const siteUrl = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecord< UnstableBase >(
				'root',
				'__unstableBase'
			)?.home,
		[]
	);

	return getPostViewTarget( postId, url, siteUrl );
}
