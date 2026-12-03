import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	getPostViewLinkProps,
	getPostViewTarget,
	onPostViewLinkClick,
	openPostView,
} from '../post-view-target';

const origin = window.location.origin;

beforeEach( () => {
	delete ( window as unknown as { __wpPostViewWindows?: unknown } )
		.__wpPostViewWindows;
} );

afterEach( () => {
	vi.restoreAllMocks();
} );

describe( 'getPostViewTarget', () => {
	it( 'names a window per post, so each post reuses its own tab', () => {
		expect( getPostViewTarget( 1234, `${ origin }/hello/` ) ).toBe(
			'wp-post-1234'
		);
		expect( getPostViewTarget( 5678, `${ origin }/hello/` ) ).toBe(
			'wp-post-5678'
		);
	} );

	it( 'does not collide with the preview window of the same post', () => {
		expect( getPostViewTarget( 1234, `${ origin }/hello/` ) ).not.toBe(
			'wp-preview-1234'
		);
	} );

	it( 'names the window for a relative permalink', () => {
		expect( getPostViewTarget( 1234, '/hello/' ) ).toBe( 'wp-post-1234' );
	} );

	// A named target gets no implicit `noopener`, so a cross-origin page could
	// navigate the editor tab through `window.opener`. Plugins can filter the
	// permalink to any URL, so fall back to `_blank`, which implies `noopener`.
	it( 'falls back to a new tab for another origin', () => {
		expect( getPostViewTarget( 1234, 'https://example.com/hello/' ) ).toBe(
			'_blank'
		);
	} );

	it( 'falls back to a new tab for another port or scheme', () => {
		const { protocol, hostname } = window.location;
		const otherScheme = protocol === 'https:' ? 'http:' : 'https:';
		expect(
			getPostViewTarget( 1234, `${ otherScheme }//${ hostname }/hello/` )
		).toBe( '_blank' );
		expect(
			getPostViewTarget( 1234, `${ protocol }//${ hostname }:9999/x/` )
		).toBe( '_blank' );
	} );

	it( 'falls back to a new tab without an ID or a link', () => {
		expect( getPostViewTarget( undefined, `${ origin }/hello/` ) ).toBe(
			'_blank'
		);
		expect( getPostViewTarget( 1234, undefined ) ).toBe( '_blank' );
	} );

	// Two sites on a subdirectory multisite share an origin and can both have a
	// post 123, so the site's own path tells them apart. It comes from the home
	// URL in the REST index, not from the admin URL, which a plugin can move.
	it( 'keeps the plain name on a single site', () => {
		expect( getPostViewTarget( 1234, `${ origin }/hello/`, origin ) ).toBe(
			'wp-post-1234'
		);
		expect(
			getPostViewTarget( 1234, `${ origin }/hello/`, `${ origin }/` )
		).toBe( 'wp-post-1234' );
	} );

	it( 'includes the site so two multisite sites do not share a tab', () => {
		const a = getPostViewTarget(
			1234,
			`${ origin }/site-a/hello/`,
			`${ origin }/site-a`
		);
		const b = getPostViewTarget(
			1234,
			`${ origin }/site-b/hello/`,
			`${ origin }/site-b`
		);
		expect( a ).toBe( 'wp-post/site-a-1234' );
		expect( b ).toBe( 'wp-post/site-b-1234' );
		expect( a ).not.toBe( b );
	} );

	it( 'ignores a trailing slash on the site URL', () => {
		expect(
			getPostViewTarget(
				1234,
				`${ origin }/site-a/hello/`,
				`${ origin }/site-a/`
			)
		).toBe( 'wp-post/site-a-1234' );
	} );

	it( 'keeps the plain name when the site URL is unknown', () => {
		expect( getPostViewTarget( 1234, `${ origin }/hello/` ) ).toBe(
			'wp-post-1234'
		);
		expect(
			getPostViewTarget( 1234, `${ origin }/hello/`, 'not a url' )
		).toBe( 'wp-post-1234' );
	} );

	it( 'falls back to a new tab for a URL it cannot parse', () => {
		expect( getPostViewTarget( 1234, 'http://%%%' ) ).toBe( '_blank' );
	} );
} );

type FakeWindow = Window & { focus: ReturnType< typeof vi.fn > };

function fakeWindow(): FakeWindow {
	return {
		opener: {},
		location: '',
		closed: false,
		focus: vi.fn(),
	} as unknown as FakeWindow;
}

function clickOn(
	attrs: { href: string; target: string },
	init: Partial< MouseEvent > = {}
) {
	const link = document.createElement( 'a' );
	link.href = attrs.href;
	link.target = attrs.target;
	const event = {
		currentTarget: link,
		button: 0,
		metaKey: false,
		ctrlKey: false,
		shiftKey: false,
		altKey: false,
		defaultPrevented: false,
		preventDefault: vi.fn(),
		...init,
	};
	onPostViewLinkClick(
		event as unknown as React.MouseEvent< HTMLAnchorElement >
	);
	return event;
}

describe( 'onPostViewLinkClick', () => {
	// A named target gets no implicit `noopener`, so clear the opener before
	// the post loads.
	it( 'opens the named window with its opener cleared', () => {
		const viewWindow = fakeWindow();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		const event = clickOn( {
			href: 'http://localhost/hello/',
			target: 'wp-post-1',
		} );
		expect( open ).toHaveBeenCalledWith(
			'http://localhost/hello/',
			'wp-post-1'
		);
		expect( viewWindow.opener ).toBeNull();
		expect( event.preventDefault ).toHaveBeenCalled();
	} );

	// A window whose opener is cleared can no longer be found by name in
	// WebKit, so it is held rather than reopened.
	it( 'reuses the window the post was last viewed in', () => {
		const viewWindow = fakeWindow();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		clickOn( { href: 'http://localhost/hello/', target: 'wp-post-1' } );
		clickOn( { href: 'http://localhost/hello-2/', target: 'wp-post-1' } );
		expect( open ).toHaveBeenCalledTimes( 1 );
		expect( viewWindow.location ).toBe( 'http://localhost/hello-2/' );
		expect( viewWindow.focus ).toHaveBeenCalled();
	} );

	it( 'opens another window once the viewer has closed the first', () => {
		const viewWindow = fakeWindow();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		clickOn( { href: 'http://localhost/hello/', target: 'wp-post-1' } );
		( viewWindow as unknown as { closed: boolean } ).closed = true;
		clickOn( { href: 'http://localhost/hello/', target: 'wp-post-1' } );
		expect( open ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'opens another window when the held one refuses to navigate', () => {
		// A sandboxed frame, such as WordPress Playground, may navigate a
		// window it opened only while it is still the opener.
		const refusing = {
			opener: {},
			closed: false,
			focus: vi.fn(),
			set location( _value: unknown ) {
				throw new DOMException( 'Blocked', 'SecurityError' );
			},
		} as unknown as Window;
		const open = vi
			.spyOn( window, 'open' )
			.mockReturnValueOnce( refusing )
			.mockReturnValue( fakeWindow() );
		clickOn( { href: 'http://localhost/hello/', target: 'wp-post-1' } );
		const event = clickOn( {
			href: 'http://localhost/hello/',
			target: 'wp-post-1',
		} );
		expect( open ).toHaveBeenCalledTimes( 2 );
		expect( event.preventDefault ).toHaveBeenCalled();
	} );

	it( 'leaves a _blank link to the browser, which adds noopener itself', () => {
		const open = vi.spyOn( window, 'open' );
		const event = clickOn( {
			href: 'http://localhost/hello/',
			target: '_blank',
		} );
		expect( open ).not.toHaveBeenCalled();
		expect( event.preventDefault ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'meta', { metaKey: true } ],
		[ 'ctrl', { ctrlKey: true } ],
		[ 'shift', { shiftKey: true } ],
		[ 'middle button', { button: 1 } ],
	] )( 'leaves a %s click to the browser', ( _label, init ) => {
		const open = vi.spyOn( window, 'open' );
		const event = clickOn(
			{ href: 'http://localhost/hello/', target: 'wp-post-1' },
			init
		);
		expect( open ).not.toHaveBeenCalled();
		expect( event.preventDefault ).not.toHaveBeenCalled();
	} );

	// `rel="noopener"` covers the link the browser follows here.
	it( 'follows the link normally when the window is blocked', () => {
		vi.spyOn( window, 'open' ).mockReturnValue( null );
		const event = clickOn( {
			href: 'http://localhost/hello/',
			target: 'wp-post-1',
		} );
		expect( event.preventDefault ).not.toHaveBeenCalled();
	} );

	it( 'still opens when the window is already on another origin', () => {
		const viewWindow = {
			set opener( _value: unknown ) {
				throw new DOMException( 'Blocked', 'SecurityError' );
			},
			location: '',
			closed: false,
			focus: vi.fn(),
		} as unknown as Window;
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		const event = clickOn( {
			href: 'http://localhost/hello/',
			target: 'wp-post-1',
		} );
		expect( open ).toHaveBeenCalledWith(
			'http://localhost/hello/',
			'wp-post-1'
		);
		expect( event.preventDefault ).toHaveBeenCalled();
	} );
} );

describe( 'getPostViewLinkProps', () => {
	// A named target, unlike `_blank`, gets no implicit `noopener`, and the
	// browser follows the link whenever the click handler does not.
	it( 'adds noopener to a named link', () => {
		expect( getPostViewLinkProps( 'wp-post-1' ) ).toEqual( {
			target: 'wp-post-1',
			rel: 'noopener',
			onClick: onPostViewLinkClick,
		} );
	} );

	it( 'leaves rel off a _blank link, which the browser handles', () => {
		expect( getPostViewLinkProps( '_blank' ) ).toEqual( {
			target: '_blank',
			rel: undefined,
			onClick: onPostViewLinkClick,
		} );
	} );
} );

describe( 'openPostView', () => {
	it( 'asks for noopener on a _blank target', () => {
		const open = vi.spyOn( window, 'open' ).mockReturnValue( fakeWindow() );
		openPostView( 'http://localhost/hello/', '_blank' );
		expect( open ).toHaveBeenCalledWith(
			'http://localhost/hello/',
			'_blank',
			'noopener'
		);
	} );

	it( 'opens the named window with its opener cleared', () => {
		const viewWindow = fakeWindow();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		openPostView( 'http://localhost/hello/', 'wp-post-1' );
		expect( open ).toHaveBeenCalledWith(
			'http://localhost/hello/',
			'wp-post-1'
		);
		expect( viewWindow.opener ).toBeNull();
	} );

	it( 'reuses the window the post was last viewed in', () => {
		const viewWindow = fakeWindow();
		const open = vi.spyOn( window, 'open' ).mockReturnValue( viewWindow );
		openPostView( 'http://localhost/hello/', 'wp-post-1' );
		openPostView( 'http://localhost/hello-2/', 'wp-post-1' );
		expect( open ).toHaveBeenCalledTimes( 1 );
		expect( viewWindow.location ).toBe( 'http://localhost/hello-2/' );
		expect( viewWindow.focus ).toHaveBeenCalled();
	} );

	// With no link to follow, a blocked window falls back to the `_blank` the
	// named target replaced, which needs `noopener` asked for explicitly.
	it( 'falls back to a _blank window with noopener when blocked', () => {
		const open = vi.spyOn( window, 'open' ).mockReturnValue( null );
		openPostView( 'http://localhost/hello/', 'wp-post-1' );
		expect( open ).toHaveBeenNthCalledWith(
			1,
			'http://localhost/hello/',
			'wp-post-1'
		);
		expect( open ).toHaveBeenNthCalledWith(
			2,
			'http://localhost/hello/',
			'_blank',
			'noopener'
		);
	} );
} );
