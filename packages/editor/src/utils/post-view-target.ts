/**
 * Keep in sync with `packages/core-fields/src/shared/post-view-window.ts`, which
 * cannot import from `@wordpress/editor`. Both files name a post's window the
 * same way, and share the windows they open.
 *
 * @see https://github.com/WordPress/gutenberg/issues/28479
 */

/**
 * Returns a key for the site, so that two sites on a subdirectory multisite,
 * which share an origin, do not share a window name. It is the site's own path,
 * and is empty on a single site.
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
 * Returns the target for a front-end link to a post, so that each post reuses
 * one tab instead of opening another on every click.
 *
 * Only a same-origin link gets a named target. A named target gets no implicit
 * `noopener`, so a cross-origin page could navigate the editor tab through
 * `window.opener`, and plugins can filter a permalink to any URL.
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
 * Returns the windows this tab has opened for posts, keyed by window name.
 *
 * The map is on `window` so that the copy of these helpers in
 * `@wordpress/core-fields` shares it. Both render in the editor, and a window
 * whose opener has been cleared can no longer be found by name, so a second map
 * would open a second tab for the same post. `@wordpress/ui`'s style runtime
 * shares its registry the same way.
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
 * Opens a post's front end in the window the target names, reusing the window
 * the post was last viewed in.
 *
 * A named window gets no implicit `noopener`, so the opener is cleared before
 * the post loads and the destination cannot navigate the editor tab, even if
 * the permalink redirects off site. Clearing it also takes the window out of
 * reach of `window.open( '', name )` in WebKit, so the window is held here
 * rather than looked up by name.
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
			// A sandboxed frame, such as WordPress Playground, may navigate a
			// window it opened only while it is still the opener, so clearing
			// the opener costs the reuse there. Open the post another time.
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
		// Already on another origin, which means the permalink redirected off
		// site. Its opener was cleared when it opened.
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
 * Handles a click on a front-end link to a post, so that the post reuses its
 * own window. See `openPostView`.
 *
 * Modified and non-primary clicks are left to the browser, which opens them in
 * a tab of their own rather than reusing the post's window. So is a click whose
 * window the browser blocks: the link carries `rel="noopener"`, so following it
 * is no weaker than the `_blank` it replaced.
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
 * Returns the props a front-end link to a post needs to reuse its window.
 *
 * `rel="noopener"` covers the clicks `onPostViewLinkClick` leaves to the
 * browser, since a named target, unlike `_blank`, gets no implicit `noopener`.
 * The script path ignores `rel`, so an ordinary click still reuses the window.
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
