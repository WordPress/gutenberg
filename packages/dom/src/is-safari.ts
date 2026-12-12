/**
 * The shape of the user agent string that Safari sends, and nothing else.
 *
 * Almost every browser includes a `Safari/…` token in its user agent string
 * for backward compatibility, so looking for that token alone matches Chrome,
 * Edge, Opera, Android WebViews and more. What tells Safari apart is that its
 * string has exactly these parts and no others:
 *
 *     Mozilla/5.0 (<Apple device>; …) AppleWebKit/… (KHTML, like Gecko) Version/… [Mobile/… ]Safari/…
 *
 * Every other browser either replaces `Version/…` with a token of its own or
 * adds one, so matching the whole string rejects them all, including browsers
 * nobody has listed, without assuming anything about the engine they run on.
 * The tests list the browsers that were checked.
 *
 * The device has to be an Apple one because other WebKit ports, such as GNOME
 * Web on Linux, send the same product tokens. An iPad that requests the
 * desktop site reports `Macintosh`, which is covered. A web view in an app
 * sends no `Version/…` or `Safari/…` token, so it does not match either.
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
 * iPadOS that are built on the same WebKit engine as Safari, such as Chrome
 * and Firefox. To work around something that affects the engine and not only
 * Safari, do not use this.
 *
 * Safari has no API that identifies it, so anything on WebKit that sends
 * exactly the user agent string of Safari cannot be told apart from it, and
 * this returns `true` there:
 *
 * - `SFSafariViewController`, the Safari sheet that apps open links in.
 * - Firefox on iOS when it requests the desktop site.
 * - Brave on iOS on the sites where it leaves out its `Brave` token, unless
 *   it exposes `navigator.brave` there, which is how it asks to be detected.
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

	return (
		navigator?.vendor === SAFARI_VENDOR &&
		! ( 'brave' in navigator ) &&
		SAFARI_USER_AGENT.test( navigator.userAgent )
	);
}
