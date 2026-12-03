/**
 * Keep in sync with `packages/core-fields/src/shared/post-view-window.ts`.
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
 * reuses one tab. Only a same-origin link gets a name, since a named target
 * gets no implicit `noopener` and a plugin can filter a permalink anywhere.
 *
 * @param postId  The ID of the post being viewed.
 * @param url     The front-end URL the link points to.
 * @param siteUrl The home URL of the site the post belongs to.
 *
 * @return The window name to reuse, or `_blank`.
 */
export function getPostViewTarget(
	postId: number | string | undefined,
	url: string | undefined,
	siteUrl?: string
): string {
	if ( postId === undefined || ! url ) {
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

type PostViewWindows = Map< string, Window >;

/**
 * Returns the windows opened for posts, keyed by window name. The map is on
 * `window` so the copy of these helpers in `@wordpress/core-fields` shares it,
 * since two maps would open two tabs for one post.
 *
 * @return The windows opened for posts.
 */
function getPostViewWindows(): PostViewWindows {
	const scope = window as Window & {
		__wpPostViewWindows?: PostViewWindows;
	};

	if ( ! scope.__wpPostViewWindows ) {
		scope.__wpPostViewWindows = new Map();
	}

	return scope.__wpPostViewWindows;
}

/**
 * Opens a post's front end, reusing the window it opened last time. The opener
 * is cleared, so the destination cannot navigate the editor tab even after a
 * redirect off site. That also hides the window from `window.open( '', name )`
 * in WebKit, so it is held here rather than looked up by name.
 *
 * @param url    The front-end URL to open.
 * @param target The window name.
 *
 * @return Whether the post was opened.
 */
function openPostViewWindow( url: string, target: string ): boolean {
	const postViewWindows = getPostViewWindows();
	const heldWindow = postViewWindows.get( target );

	if ( heldWindow && ! heldWindow.closed ) {
		try {
			heldWindow.location = url as string & Location;
			heldWindow.focus();
			return true;
		} catch {
			// A sandboxed frame, such as Playground, may navigate a window only
			// while it is still its opener.
			postViewWindows.delete( target );
		}
	}

	const viewWindow = window.open( url, target );
	if ( ! viewWindow ) {
		postViewWindows.delete( target );
		return false;
	}

	try {
		viewWindow.opener = null;
	} catch {
		// Already on another origin. Its opener was cleared when it opened.
	}

	postViewWindows.set( target, viewWindow );
	return true;
}

/**
 * Opens a post's front end, in the window `getPostViewTarget` names.
 *
 * @param url    The front-end URL to open.
 * @param target The window name, or `_blank`.
 */
export function openPostView( url: string, target: string ): void {
	// Unlike a link, `window.open()` has no implicit `noopener`.
	if ( target === '_blank' || ! openPostViewWindow( url, target ) ) {
		window.open( url, '_blank', 'noopener' );
	}
}

/**
 * Handles a click on a front-end link to a post. Modified clicks, and a click
 * whose window the browser blocks, are left to the browser, which the link's
 * `rel="noopener"` covers.
 *
 * @param event The click event.
 */
export function onPostViewLinkClick(
	event: React.MouseEvent< HTMLAnchorElement >
): void {
	const link = event.currentTarget;
	const target = link.target;

	// The browser gives a `_blank` link `noopener` already.
	if ( ! target || target === '_blank' ) {
		return;
	}

	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	) {
		return;
	}

	if ( openPostViewWindow( link.href, target ) ) {
		event.preventDefault();
	}
}

/**
 * Returns the props a front-end link to a post needs. `rel="noopener"` covers
 * the clicks left to the browser; the script path ignores it, so an ordinary
 * click still reuses the window.
 *
 * @param target The window name, from `getPostViewTarget`.
 *
 * @return The link's `target`, `rel` and `onClick` props.
 */
export function getPostViewLinkProps( target: string ): {
	target: string;
	rel?: string;
	onClick: ( event: React.MouseEvent< HTMLAnchorElement > ) => void;
} {
	return {
		target,
		rel: target === '_blank' ? undefined : 'noopener',
		onClick: onPostViewLinkClick,
	};
}
