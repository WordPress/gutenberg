/**
 * Keep in sync with `packages/core-fields/src/shared/post-view-target.ts`.
 *
 * @see https://github.com/WordPress/gutenberg/issues/28479
 */

/**
 * Returns the site's own path, so two sites on a subdirectory multisite do not
 * share a window name. It is empty on a single site.
 *
 * @param siteUrl The home URL of the site the post belongs to.
 *
 * @return The site's path, or an empty string.
 */
function getSiteKey( siteUrl: string | undefined ): string {
	if ( ! siteUrl ) {
		return '';
	}

	try {
		const { pathname } = new URL( siteUrl );
		return pathname === '/' ? '' : pathname.replace( /\/$/, '' );
	} catch {
		return '';
	}
}

/**
 * Returns the window a front-end link to a post should target, so each post
 * reuses one tab the way a preview does. Only a same-origin link is named,
 * since a named window keeps its opener and a plugin can filter a permalink to
 * any host.
 *
 * @param postId  The ID of the post being viewed.
 * @param url     The front-end URL the link points to.
 * @param siteUrl The home URL of the site the post belongs to.
 *
 * @return The window name to reuse, or `_blank`.
 */
export function getPostViewTarget(
	postId: number | string | null | undefined,
	url: string | null | undefined,
	siteUrl?: string
): string {
	if ( postId === undefined || postId === null || ! url ) {
		return '_blank';
	}

	try {
		const { origin } = new URL( url, document.baseURI );
		if ( origin !== window.location.origin ) {
			return '_blank';
		}
	} catch {
		return '_blank';
	}

	return `wp-post${ getSiteKey( siteUrl ) }-${ postId }`;
}
