/**
 * The shape of the user agent string that Safari sends, and nothing else.
 *
 * Almost every browser includes a `Safari/…` token in its user agent string
 * for backward compatibility, so looking for that token alone matches Chrome,
 * Edge, Opera, Samsung Internet, Android WebViews and more. What tells Safari
 * apart is that its string has exactly these parts and no others:
 *
 *     Mozilla/5.0 (<Apple device>; …) AppleWebKit/… (KHTML, like Gecko) Version/… [Mobile/… ]Safari/…
 *
 * Every other browser either replaces `Version/…` with its own token (`CriOS/…`
 * for Chrome on iOS, `FxiOS/…` for Firefox on iOS, `GSA/…` for the Google app)
 * or adds a token of its own (`EdgiOS/…`, `OPT/…`, `Ddg/…`, `YaBrowser/…`,
 * `Chrome/…`, `[FBAN/…]`, …). Matching the whole string rejects all of them
 * by the token they add, including browsers this list does not name, without
 * assuming anything about the engine they run on.
 *
 * The device has to be an Apple one because other WebKit ports, such as GNOME
 * Web on Linux, send the same product tokens. An iPad that requests the
 * desktop site reports `Macintosh`, which is covered.
 *
 * In-app web views (`WKWebView`) send no `Version/…` or `Safari/…` token, so
 * they do not match either.
 */
const SAFARI_USER_AGENT =
	/^Mozilla\/5\.0 \((?:Macintosh|iPhone|iPad|iPod)[^)]*\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Version\/[\d.]+ (?:Mobile\/\w+ )?Safari\/[\d.]+$/;

/**
 * The value of `navigator.vendor` in Safari. Chromium browsers report
 * `Google Inc.` and Firefox reports an empty string, even when they are set
 * to send Safari's user agent string, which is what the device emulation of
 * their developer tools does.
 */
const SAFARI_VENDOR = 'Apple Computer, Inc.';

/**
 * Whether the browser is Safari: on a Mac, an iPhone or an iPad.
 *
 * Returns `false` for every other browser, including the ones on iOS and
 * iPadOS that are built on the same WebKit engine as Safari (Chrome, Firefox,
 * Edge, Opera, DuckDuckGo, Brave, the Google app, in-app browsers). To work
 * around something that affects the engine and not only Safari, detect the
 * feature instead.
 *
 * Safari has no API that identifies it: it does not implement
 * `navigator.userAgentData`, and what it adds to the page, such as
 * `GestureEvent`, comes from WebKit and is in every browser built on it. So
 * anything on WebKit that sends exactly the user agent string of Safari
 * cannot be told apart from it, and this returns `true` there:
 *
 * - `SFSafariViewController`, the Safari sheet that apps open links in.
 * - Firefox on iOS when it requests the desktop site.
 * - Brave on iOS on the sites where it leaves out its `Brave` token, unless
 *   it exposes `navigator.brave` there.
 * - An app whose web view is set to send the user agent string of Safari.
 *
 * @param _window The window to check. Defaults to the global `window`.
 *
 * @return Whether the browser is Safari. Always `false` where there is no
 *         window, such as during server-side rendering.
 */
export function isSafari( _window?: Window ): boolean {
	if ( ! _window ) {
		if ( typeof window === 'undefined' ) {
			return false;
		}

		_window = window;
	}

	const { navigator } = _window;

	if ( ! navigator || typeof navigator.userAgent !== 'string' ) {
		return false;
	}

	if ( navigator.vendor !== SAFARI_VENDOR ) {
		return false;
	}

	// Brave on iOS adds a `Brave` token to the user agent string of Safari,
	// but leaves it out on sites that break with it. `navigator.brave` is
	// how it asks to be detected.
	if ( 'brave' in navigator ) {
		return false;
	}

	return SAFARI_USER_AGENT.test( navigator.userAgent );
}
