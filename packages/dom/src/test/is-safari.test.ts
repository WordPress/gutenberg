import { describe, expect, it } from 'vitest';
import { isSafari } from '../is-safari';

const APPLE = 'Apple Computer, Inc.';
const GOOGLE = 'Google Inc.';
const MOZILLA = '';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const WEBKIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const BLINK = 'AppleWebKit/537.36 (KHTML, like Gecko)';

const SAFARI_MAC = `${ MAC } ${ WEBKIT } Version/26.0 Safari/605.1.15`;
const SAFARI_IPHONE = `${ IPHONE } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1`;

function createWindow(
	userAgent: string,
	vendor: string,
	extra: Record< string, unknown > = {}
) {
	return { navigator: { userAgent, vendor, ...extra } } as unknown as Window;
}

describe( 'isSafari', () => {
	it.each( [
		[ 'Safari on macOS', SAFARI_MAC ],
		[
			'Safari 17 on macOS',
			`${ MAC } ${ WEBKIT } Version/17.4.1 Safari/605.1.15`,
		],
		[
			'Safari 5 on Mac OS X',
			'Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; en-us) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1',
		],
		[ 'Safari on iPhone', SAFARI_IPHONE ],
		[
			'Safari 17 on iPhone',
			`Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) ${ WEBKIT } Version/17.4.1 Mobile/15E148 Safari/604.1`,
		],
		// Safari froze the OS version at 18_6 in iOS 26. Earlier builds of
		// iOS 26 reported it.
		[
			'Safari on iPhone, OS version not frozen',
			`Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1`,
		],
		[
			'Safari on iPad, mobile site',
			`${ IPAD } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1`,
		],
		// iPadOS asks for the desktop site by default, and then sends the
		// same user agent string as Safari on a Mac.
		[ 'Safari on iPad, desktop site', SAFARI_MAC ],
		[
			'Safari on iPod touch',
			`Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) ${ WEBKIT } Version/15.8 Mobile/15E148 Safari/604.1`,
		],
	] )( 'returns true for %s', ( _name, userAgent ) => {
		expect( isSafari( createWindow( userAgent, APPLE ) ) ).toBe( true );
	} );

	/*
	 * Every user agent string below contains a `Safari/…` token. Each is
	 * checked twice: with the vendor its browser reports, and with the vendor
	 * Safari reports, to prove that the user agent string alone rules it out.
	 */
	it.each( [
		// Desktop.
		[
			'Chrome on macOS',
			`${ MAC } ${ BLINK } Chrome/143.0.0.0 Safari/537.36`,
			GOOGLE,
		],
		[
			'Chrome on Windows',
			`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${ BLINK } Chrome/143.0.0.0 Safari/537.36`,
			GOOGLE,
		],
		[
			'Chromium on Linux',
			`Mozilla/5.0 (X11; Linux x86_64) ${ BLINK } Ubuntu Chromium/143.0.0.0 Chrome/143.0.0.0 Safari/537.36`,
			GOOGLE,
		],
		[
			'Edge on macOS',
			`${ MAC } ${ BLINK } Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`,
			GOOGLE,
		],
		[
			'Opera on macOS',
			`${ MAC } ${ BLINK } Chrome/143.0.0.0 Safari/537.36 OPR/127.0.0.0`,
			GOOGLE,
		],
		[
			'DuckDuckGo on macOS',
			`${ MAC } ${ WEBKIT } Version/26.0 Safari/605.1.15 Ddg/26.0`,
			APPLE,
		],
		[
			'GNOME Web on Linux',
			`Mozilla/5.0 (X11; Linux x86_64) ${ WEBKIT } Version/17.0 Safari/605.1.15`,
			APPLE,
		],
		// Android.
		[
			'Chrome on Android',
			`Mozilla/5.0 (Linux; Android 10; K) ${ BLINK } Chrome/143.0.0.0 Mobile Safari/537.36`,
			GOOGLE,
		],
		[
			'Samsung Internet',
			`Mozilla/5.0 (Linux; Android 10; K) ${ BLINK } SamsungBrowser/30.0 Chrome/143.0.0.0 Mobile Safari/537.36`,
			GOOGLE,
		],
		[
			'Android WebView',
			`Mozilla/5.0 (Linux; Android 16; SM-A566B Build/BP4A.251205.006; wv) ${ BLINK } Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`,
			GOOGLE,
		],
		[
			'Android Browser',
			'Mozilla/5.0 (Linux; U; Android 4.0.3; en-us; GT-I9100 Build/IML74K) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30',
			GOOGLE,
		],
		[
			'Edge on Android',
			`Mozilla/5.0 (Linux; Android 10; K) ${ BLINK } Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`,
			GOOGLE,
		],
		[
			'DuckDuckGo on Android',
			`Mozilla/5.0 (Linux; Android 10; K) ${ BLINK } Chrome/143.0.0.0 Mobile DuckDuckGo/5 Safari/537.36`,
			GOOGLE,
		],
		// iOS and iPadOS, where the browsers below run on WebKit.
		[
			'Chrome on iPhone',
			`${ IPHONE } ${ WEBKIT } CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Chrome on iPad, desktop site',
			`${ MAC } ${ WEBKIT } CriOS/143 Version/11.1.1 Safari/605.1.15`,
			APPLE,
		],
		[
			'Firefox on iPhone',
			`${ IPHONE } ${ WEBKIT } FxiOS/146.0 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Firefox Focus on iPhone',
			`${ IPHONE } ${ WEBKIT } FxiOS/146.0 Mobile/15E148 Version/15.0 Safari/605.1.15`,
			APPLE,
		],
		[
			'Edge on iPhone',
			`${ IPHONE } ${ WEBKIT } EdgiOS/143.0.3650.75 Version/26.0 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Opera on iPhone',
			`${ IPHONE } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1 OPT/6.7.2`,
			APPLE,
		],
		[
			'Opera Mini on iPhone',
			`${ IPHONE } ${ WEBKIT } OPiOS/16.0.15.124050 Mobile/15E148 Safari/9537.53`,
			APPLE,
		],
		[
			'DuckDuckGo on iPhone',
			`${ IPHONE } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1 Ddg/26.0`,
			APPLE,
		],
		[
			'DuckDuckGo on iPhone, older versions',
			`${ IPHONE } ${ WEBKIT } Version/17.4 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`,
			APPLE,
		],
		[
			'Brave on iPhone',
			`${ IPHONE } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1 Brave`,
			APPLE,
		],
		[
			'Brave on iPhone, versioned token',
			`${ IPHONE } ${ WEBKIT } Version/26.0 Mobile/15E148 Safari/604.1 Brave/1`,
			APPLE,
		],
		[
			'Brave on iPad, desktop site',
			`${ MAC } ${ WEBKIT } Version/26.0 Safari/605.1.15 Brave`,
			APPLE,
		],
		[
			'Vivaldi on iPhone',
			`Mozilla/5.0 (iPhone; CPU iPhone OS 26_4_2 like Mac OS X) ${ WEBKIT } CriOS/146.0.0.0 Mobile/15E148 Safari/604.1 VivaiOS/VivaldiVersion/7.9`,
			APPLE,
		],
		[
			'Chrome on iPhone, OS version not frozen',
			`Mozilla/5.0 (iPhone; CPU iPhone OS 26_0_0 like Mac OS X) ${ WEBKIT } CriOS/138.0.7204.119 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Google app on iPhone',
			`${ IPHONE } ${ WEBKIT } GSA/423.5.920392540 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Yandex Browser on iPhone',
			`${ IPHONE } ${ WEBKIT } Version/26.0 YaBrowser/26.8.4.594.10 SA/3 Mobile/15E148 Safari/604.1`,
			APPLE,
		],
		[
			'Facebook in-app browser on iPhone',
			`${ IPHONE } ${ WEBKIT } Mobile/23G83 Safari/604.1 [FBAN/FBIOS;FBAV/577.1.0.69.74;FBBV/1;FBDV/iPhone17,1;FBMD/iPhone;FBSN/iOS;FBSV/26.0;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/80]`,
			APPLE,
		],
		[
			'Instagram in-app browser on iPhone',
			`${ IPHONE } ${ WEBKIT } Mobile/15E148 Safari/604.1 Instagram 410.0.0.25.74 (iPhone17,1; iOS 26_0; en_US; en; scale=3.00; 1206x2622; 123456789)`,
			APPLE,
		],
	] )( 'returns false for %s', ( _name, userAgent, vendor ) => {
		expect( userAgent ).toContain( 'Safari/' );
		expect( isSafari( createWindow( userAgent, vendor ) ) ).toBe( false );
		expect( isSafari( createWindow( userAgent, APPLE ) ) ).toBe( false );
	} );

	it.each( [
		[
			'Firefox on macOS',
			'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0',
			MOZILLA,
		],
		[
			'a web view in an iPhone app',
			`${ IPHONE } ${ WEBKIT } Mobile/15E148`,
			APPLE,
		],
		[
			'jsdom',
			'Mozilla/5.0 (darwin) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/26.1.0',
			APPLE,
		],
		[ 'an empty user agent string', '', APPLE ],
	] )( 'returns false for %s', ( _name, userAgent, vendor ) => {
		expect( isSafari( createWindow( userAgent, vendor ) ) ).toBe( false );
	} );

	it( 'returns false for a browser on another engine that sends the user agent string of Safari', () => {
		// The device emulation in the developer tools of Chromium browsers
		// does this, and so could a browser on iOS that ships its own engine.
		expect( isSafari( createWindow( SAFARI_IPHONE, GOOGLE ) ) ).toBe(
			false
		);
		expect( isSafari( createWindow( SAFARI_MAC, MOZILLA ) ) ).toBe( false );
	} );

	it( 'returns false for Brave when it sends the user agent string of Safari', () => {
		expect(
			isSafari(
				createWindow( SAFARI_IPHONE, APPLE, {
					brave: { isBrave: () => Promise.resolve( true ) },
				} )
			)
		).toBe( false );
	} );

	/*
	 * These are not Safari, but nothing a page can read says so. The tests
	 * record the limit; they do not endorse the result.
	 */
	it.each( [
		// It hardcodes this string, without its `FxiOS` token.
		[
			'Firefox on iOS requesting the desktop site',
			`${ MAC } ${ WEBKIT } Version/26.4 Safari/605.1.15`,
		],
		// The Safari sheet that apps open links in.
		[ 'SFSafariViewController', SAFARI_IPHONE ],
		[
			'Brave on iOS on a site where it leaves out its token and `navigator.brave`',
			SAFARI_IPHONE,
		],
		[
			'an app whose web view is set to send the user agent string of Safari',
			SAFARI_IPHONE,
		],
	] )( 'cannot tell Safari apart from %s', ( _name, userAgent ) => {
		expect( isSafari( createWindow( userAgent, APPLE ) ) ).toBe( true );
	} );

	it( 'returns false when the window has no navigator', () => {
		expect( isSafari( {} as Window ) ).toBe( false );
	} );

	it( 'returns false where there is no window', () => {
		expect( typeof window ).toBe( 'undefined' );
		expect( isSafari() ).toBe( false );
	} );
} );
