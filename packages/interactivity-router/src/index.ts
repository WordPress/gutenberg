import { store, privateApis, getConfig } from '@wordpress/interactivity';
import { closestHtmlDirectiveElement } from './html-directive-element';
import { preloadStyles, applyStyles, type StyleElement } from './assets/styles';
import {
	preloadScriptModules,
	importScriptModules,
	markScriptModuleAsResolved,
	type ScriptModuleLoad,
} from './assets/script-modules';

const {
	getRegionRootFragment,
	cloneElement,
	initialVdomPromise,
	toVdom,
	parseDirectiveValue,
	getInteractiveNamespace,
	render,
	parseServerData,
	populateServerData,
	batch,
	routerRegions,
	h: createElement,
	navigationSignal,
	sessionId,
	warn,
	afterNextFrame,
	getScope,
	runWithoutScope,
} = privateApis(
	'I acknowledge that using private APIs means my theme or plugin will inevitably break in the next version of WordPress.'
);

const regionAttr = `data-wp-router-region`;
const interactiveAttr = `data-wp-interactive`;
const regionsSelector = `[${ interactiveAttr }][${ regionAttr }], [${ interactiveAttr }] [${ regionAttr }]`;

/**
 * Finds router regions outside `data-wp-html` content, in document order.
 *
 * A region is admitted when it carries `data-wp-interactive` itself or sits
 * inside an element that does; a region without its own `data-wp-interactive`
 * uses the namespace of its nearest interactive ancestor. Regions with neither
 * are never hydrated and are not discovered.
 *
 * The `data-wp-html` check starts at the region's parent, because
 * `data-wp-router-region` takes precedence over `data-wp-html` on the region
 * itself. Regions nested in other regions are kept, so `preparePage()` can
 * handle them as part of their parent's content.
 *
 * @param dom Document whose regions should be discovered.
 * @return Router region elements that carry or inherit a namespace, outside
 *         `data-wp-html` content.
 */
const discoverRegions = ( dom: Document ): Element[] =>
	Array.from( dom.querySelectorAll( regionsSelector ) ).filter(
		( region ) => ! closestHtmlDirectiveElement( region.parentElement )
	);

export interface NavigateOptions {
	force?: boolean;
	html?: string;
	replace?: boolean;
	timeout?: number;
	loadingAnimation?: boolean;
	screenReaderAnnouncement?: boolean;
	/**
	 * Who started this navigation, published on `state.initiator` while the
	 * navigation is in flight. A nonempty string (for example a router region
	 * id) is used as is. `null` suppresses attribution silently. When omitted,
	 * the router derives it from the directive scope the action was called from.
	 * An empty string or any other invalid value resolves to `null`, warns when
	 * `SCRIPT_DEBUG` is enabled, and never derives an initiator.
	 */
	initiator?: string | null;
}

export interface PrefetchOptions {
	force?: boolean;
	html?: string;
}

interface VdomParams {
	vdom?: WeakMap< Element, any >;
}

interface Page {
	url: string;
	regions: Record< string, any >;
	regionsToAttach: Record< string, string >;
	styles: StyleElement[];
	scriptModules: ScriptModuleLoad[];
	title: string;
	initialData: any;
}

type PreparePage = (
	url: string,
	dom: Document,
	params?: VdomParams
) => Promise< Page >;

// The cache of visited and prefetched pages, stylesheets and scripts.
const pages = new Map< string, Promise< Page | false > >();

// Helper to remove domain and hash from the URL. We are only interesting in
// caching the path and the query.
const getPagePath = ( url: string ) => {
	const u = new URL( url, window.location.href );
	return u.pathname + u.search;
};

/**
 * Parses the given region's directive using the runtime's shared directive
 * value parser.
 *
 * @param region Region element.
 * @return The region `id` and optional `attachTo` selector.
 */
const parseRegionAttribute = ( region: Element ) => {
	const { value } = parseDirectiveValue(
		region.getAttribute( regionAttr ) ?? ''
	);
	if ( typeof value === 'string' ) {
		return { id: value };
	}
	return {
		id: value.id as string,
		attachTo: value.attachTo as string | undefined,
	};
};

/**
 * Extracts the region id from a `data-wp-router-region` attribute value.
 *
 * The parser returns either a string or an object with an `id` property. Only
 * a nonempty string id counts; anything else yields `null`.
 *
 * @param value The raw `data-wp-router-region` attribute value, or `null`.
 * @return The region id, or `null` when no usable id is present.
 */
const parseRegionId = ( value: string | null ): string | null => {
	if ( value === null ) {
		return null;
	}
	const { value: parsedValue } = parseDirectiveValue( value );
	const id = typeof parsedValue === 'string' ? parsedValue : parsedValue.id;
	return typeof id === 'string' && id ? id : null;
};

/**
 * Converts a top-level router region to vDOM.
 *
 * The region's unprefixed directives resolve against the namespace of its
 * nearest `data-wp-interactive` ancestor in the document that supplied it,
 * exactly as hydrating that document would resolve them. A
 * `data-wp-interactive` on the region or inside it takes precedence. A region
 * without such an ancestor is converted without a namespace.
 *
 * @param region Region element, in the document that supplies it.
 * @return The region's vDOM.
 */
const regionToVdom = ( region: Element ) => {
	const ancestor = region.parentElement?.closest( `[${ interactiveAttr }]` );
	return ancestor
		? toVdom(
				region,
				getInteractiveNamespace(
					parseDirectiveValue(
						ancestor.getAttribute( interactiveAttr ) ?? ''
					).value
				)
			)
		: toVdom( region );
};

/**
 * Clones the content of the router region vDOM passed as argument.
 *
 * The function creates a new VNode instance removing all priority levels up to
 * the one containing the router-region directive, which should have evaluated
 * in advance.
 *
 * @param vdom A router region's VNode.
 * @return The VNode for the passed router region's content.
 */
const cloneRouterRegionContent = ( vdom: any ) => {
	if ( ! vdom ) {
		return vdom;
	}
	const allPriorityLevels: string[][] = vdom.props.priorityLevels;
	const routerRegionLevel = allPriorityLevels.findIndex( ( level ) =>
		level.includes( 'router-region' )
	);
	const priorityLevels =
		routerRegionLevel !== -1
			? allPriorityLevels.slice( routerRegionLevel + 1 )
			: allPriorityLevels;

	return priorityLevels.length > 0
		? createElement( vdom.type, {
				...vdom.props,
				priorityLevels,
			} )
		: vdom.props.element;
};

/**
 * IDs of router regions with an `attachTo` property pointing to the same parent
 * element.
 */
const regionsToAttachByParent = new WeakMap< Element, string[] >();

/**
 * Root fragment of the attached router regions of each parent, and the vDOMs it
 * renders, by region id. Regions sharing a parent render in one commit, keyed by
 * their id, so none of them is ever diffed into another.
 */
const rootFragmentsByParent = new WeakMap<
	Element,
	{ fragment?: any; vdoms: Map< string, any > }
>();

/**
 * Set of router regions using the `attachTo` property that are present in the
 * initial page.
 *
 * These regions should be treated as regular regions without the `attachTo`
 * attribute as they don't need to be appended; they are already in the HTML.
 */
const initialRegionsToAttach = new Set< string >();

/**
 * Checks whether a fetched response can be processed as a page.
 *
 * Only a successful, same-origin response that the browser would display as
 * an HTML page is accepted. Any other response, such as an uploaded file
 * served with a non-HTML content type, is rejected so that none of its content
 * is processed.
 *
 * @param response The fetched response.
 * @return Whether the response can be processed as a page.
 */
const isValidPageResponse = ( response: Response ) => {
	if ( response.status !== 200 ) {
		return false;
	}

	// The final URL, after redirects, must be in the same origin.
	try {
		if ( new URL( response.url ).origin !== window.location.origin ) {
			return false;
		}
	} catch {
		return false;
	}

	// The browser parses only `text/html` with the HTML parser, which is the
	// parser the router uses. `DOMParser` parses with scripting disabled, so
	// its result can still differ from the browser's. A `,` means that the
	// response has more than one content type header.
	const contentType = response.headers.get( 'content-type' ) ?? '';
	if (
		contentType.includes( ',' ) ||
		contentType.split( ';' )[ 0 ].trim().toLowerCase() !== 'text/html'
	) {
		return false;
	}

	return true;
};

/**
 * Fetches and prepares a page from a given URL.
 *
 * @param url          The path and query of the page to fetch.
 * @param options      Options for the fetch operation.
 * @param options.html Optional HTML content. If provided, the function will use
 *                     this instead of fetching from the URL.
 * @return             A Promise that resolves to the prepared page, or false if
 *                     there was an error during fetching or preparation, or if
 *                     the fetched response is not a valid page.
 */
const fetchPage = async ( url: string, { html }: { html: string } ) => {
	try {
		if ( ! html ) {
			// Only a same-origin URL can be fetched.
			const requestUrl = new URL( url, window.location.href );
			if ( requestUrl.origin !== window.location.origin ) {
				return false;
			}
			// Some `window.fetch` wrappers call string methods on the input.
			const res = await window.fetch( requestUrl.href );
			if ( ! isValidPageResponse( res ) ) {
				return false;
			}
			html = await res.text();
		}
		const dom = new window.DOMParser().parseFromString( html, 'text/html' );
		return await preparePage( url, dom );
	} catch {
		return false;
	}
};

/**
 * Processes a DOM document to extract router regions and related resources.
 *
 * This function analyzes the provided DOM document and creates a virtual DOM
 * representation of regions marked with a `router-region` directive outside
 * `data-wp-html` content.
 * It also extracts and preloads associated styles and scripts to prepare for
 * rendering the page.
 *
 * @param url             The URL associated with the page, used for asset
 *                        loading and caching.
 * @param dom             The DOM document to process.
 * @param vdomParams      Optional parameters for virtual DOM processing.
 * @param vdomParams.vdom An optional existing virtual DOM cache to check for
 *                        regions. If a region exists in this cache, it will be
 *                        reused instead of creating a new vDOM representation.
 * @return                A Promise that resolves to a {@link Page} object
 *                        containing the virtual DOM for discovered router regions,
 *                        preloaded styles and scripts, page title, and initial
 *                        server-rendered data.
 */
const preparePage: PreparePage = async ( url, dom, { vdom } = {} ) => {
	// Remove all noscript elements as they're irrelevant when request is served via router.
	// This prevents browsers from extracting styles from noscript tags.
	dom.querySelectorAll( 'noscript' ).forEach( ( el ) => el.remove() );

	// Preserve every extracted region id as an own enumerable key, including
	// ids that collide with Object.prototype properties.
	const regions: Record< string, any > = Object.create( null );
	// Preserve every extracted attachment selector under its region id for the
	// render pass, including ids that collide with Object.prototype properties.
	const regionsToAttach: Record< string, string > = Object.create( null );
	discoverRegions( dom ).forEach( ( region ) => {
		const { id, attachTo } = parseRegionAttribute( region );

		if ( region.parentElement.closest( `[${ regionAttr }]` ) ) {
			regions[ id ] = undefined;
		} else {
			regions[ id ] = vdom?.has( region )
				? vdom.get( region )
				: regionToVdom( region );
		}

		if ( attachTo && ! initialRegionsToAttach.has( id ) ) {
			regionsToAttach[ id ] = attachTo;
		}
	} );

	const title = dom.querySelector( 'title' )?.innerText;
	const initialData = parseServerData( dom );

	// Wait for styles and modules to be ready.
	const [ styles, scriptModules ] = await Promise.all( [
		Promise.all( preloadStyles( dom ) ),
		Promise.all( preloadScriptModules( dom ) ),
	] );

	return {
		regions,
		regionsToAttach,
		styles,
		scriptModules,
		title,
		initialData,
		url,
	};
};

/**
 * Finds the first element matching `selector` in the live document that
 * neither has inert `data-wp-html` content nor sits inside it.
 *
 * @param selector CSS selector resolved against the live document.
 * @return The first usable element, or null if none exists or the selector
 *         is invalid.
 */
const resolveAttachTarget = ( selector: string ): Element | null => {
	try {
		for ( const element of document.querySelectorAll( selector ) ) {
			if ( ! closestHtmlDirectiveElement( element ) ) {
				return element;
			}
		}
	} catch {
		// Invalid CSS selectors have no usable target; navigation still completes.
	}
	return null;
};

/**
 * Renders a page by applying styles, populating server data, rendering regions,
 * and updating the document title. Pending attachments resolve against the live
 * document on every render, including history restores. A region without a
 * usable target is omitted from this render without altering the cached page.
 * Preact callbacks invoked while attaching regions run without a directive
 * scope.
 *
 * @param page The {@link Page} object to render.
 */
const renderPage = ( page: Page ) => {
	applyStyles( page.styles );

	// Keep skipped attachments out of this render without changing the cache.
	// A null prototype prevents deleted ids such as `constructor` from resolving
	// to inherited properties when attachment fragments look them up later.
	const regions: Page[ 'regions' ] = Object.assign(
		Object.create( null ),
		page.regions
	);

	batch( () => {
		// Updates the server data.
		populateServerData( page.initialData );

		// Triggers navigation invalidations (`getServerState` and
		// `getServerContext`).
		navigationSignal.value += 1;

		// Resets all router regions before setting the actual values.
		( routerRegions as Map< string, any > ).forEach( ( signal ) => {
			signal.value = null;
		} );

		// Inits regions with attachTo that don't exist yet.
		const parentsToUpdate = new Set< Element >();
		for ( const id in page.regionsToAttach ) {
			const parent = resolveAttachTarget( page.regionsToAttach[ id ] );
			if ( ! parent ) {
				delete regions[ id ];
				continue;
			}
			// A nested region renders as part of its ancestor.
			if ( ! regions[ id ] ) {
				continue;
			}
			if ( ! regionsToAttachByParent.has( parent ) ) {
				regionsToAttachByParent.set( parent, [] );
			}
			const ids = regionsToAttachByParent.get( parent );
			if ( ! ids.includes( id ) ) {
				ids.push( id );
				parentsToUpdate.add( parent );
			}
		}

		// Updates all existing regions.
		for ( const id in regions ) {
			if ( routerRegions.has( id ) ) {
				routerRegions.get( id ).value = cloneRouterRegionContent(
					regions[ id ]
				);
			}
		}

		// Renders the regions attached to each parent in one commit.
		parentsToUpdate.forEach( ( parent ) => {
			if ( ! rootFragmentsByParent.has( parent ) ) {
				rootFragmentsByParent.set( parent, { vdoms: new Map() } );
			}
			const attached = rootFragmentsByParent.get( parent );
			// A region missing from this page keeps its last vDOM, so its cleared
			// signal empties it. Leaving it out would unmount it for good, as
			// returning to a page that has it doesn't render the parent again.
			for ( const id of regionsToAttachByParent.get( parent ) ) {
				if ( regions[ id ] ) {
					attached.vdoms.set(
						id,
						cloneElement( regions[ id ], { key: id } )
					);
				}
			}
			const vdoms = [ ...attached.vdoms.values() ];
			if ( ! attached.fragment ) {
				const roots = vdoms.map( ( { props, type } ) => {
					const root = document.createElement(
						typeof type === 'function' ? props.type : type
					);
					parent.appendChild( root );
					return root;
				} );
				attached.fragment = getRegionRootFragment( roots );
			}
			runWithoutScope( () => render( vdoms, attached.fragment ) );
		} );
	} );

	if ( page.title ) {
		document.title = page.title;
	}
};

/**
 * Loads the given page forcing a full page reload.
 *
 * The function returns a promise that won't resolve, useful to prevent any
 * potential feedback indicating that the navigation has finished while the new
 * page is being loaded.
 *
 * @param href The page href.
 * @return Promise that never resolves.
 */
const forcePageReload = ( href: string ) => {
	window.location.assign( href );
	return new Promise( () => {} );
};

// Safety timer (in ms) that resets a stuck `state.navigating`. It is armed in
// two places: at the start of the popstate handler and right before
// `navigate()` falls back to a full page reload. Both paths can leave a
// navigation that never reaches its own end write (a promise that never
// settles, or a reload whose new document never arrives), so this timer sets
// `navigating` back to `false` after the bound. The callback only writes if
// the navigation still holds the current token and `navigating` is still
// `true`, so a navigation that ended normally or was superseded makes it a
// no-op. It leaves `initiator` untouched, like every other end write.
// Browsers may delay the callback in background tabs; the guard makes that
// harmless.
//
// The value matches `navigate()`'s default `timeout` by choice, but the two
// are independent.
const LIFECYCLE_RELEASE_BOUND = 10000;

// Reloads the page on the popstate exits below and ends a superseded
// lifecycle. If a navigation was in flight, the traversal superseded it:
// end its lifecycle and clear the retained `initiator`, writing only the
// keys that actually change so no watcher is notified for nothing. The
// `finally` guarantees the discharge runs even if `reload()` throws
// synchronously or the new document never arrives.
const reloadAndDischarge = ( token: number ) => {
	try {
		window.location.reload();
	} finally {
		if (
			currentNavigationId === token &&
			( state.navigating ||
				( state.initiator !== null && state.initiator !== undefined ) )
		) {
			batch( () => {
				if ( state.navigating ) {
					state.navigating = false;
				}
				if ( state.initiator !== null ) {
					state.initiator = null;
				}
			} );
		}
	}
};

// The navigation type the browser reported, through its Navigation API, for
// the latest change of the current history entry. The browser reports it
// right before the `popstate` that change fires, so the listener below can
// tell a fragment navigation (`push` or `replace`), such as an in-page link
// click, from a back/forward traversal (`traverse`). It stays `null` where the
// browser has no Navigation API, and every `popstate` is then handled as a
// traversal.
let entryChangeType: NavigationType | null = null;
window.navigation?.addEventListener( 'currententrychange', ( event ) => {
	entryChangeType = event.navigationType;
} );

// Listen to the back and forward buttons and restore the page if it's in the
// cache.
//
// Every write that ends a navigation lifecycle in this file (in `navigate()`'s
// `finally`, in this handler, and in the release timers) is guarded by
// `currentNavigationId === token`. Any new lifecycle write needs the same
// guard, or a stale navigation could end a newer one. Derivation reads
// whatever scope is ambient at `navigate()` entry: an unwrapped `watch()`
// callback contributes no scope, while a `withScope()`-wrapped callback
// contributes the scope it installed.
window.addEventListener( 'popstate', async () => {
	// A fragment navigation, such as an in-page link click, is not a
	// navigation start. While an `actions.navigate()` call is in flight, it
	// only brings `state.url` to the new URL: the call keeps the token,
	// renders its page and ends the lifecycle. Otherwise, it is handled like a
	// traversal below.
	if (
		( entryChangeType === 'push' || entryChangeType === 'replace' ) &&
		currentNavigationId === navigateCallId &&
		state.navigating
	) {
		state.url = window.location.href;
		return;
	}

	const pagePath = getPagePath( window.location.href ); // Remove hash.

	// Claim the lifecycle token (see the `navigationId` comment above
	// `navigate()`). From here on this handler is responsible for ending the
	// lifecycle on every exit path.
	const token = ++navigationId;
	currentNavigationId = token;

	// Arm the release timer before deciding whether to reload, so that a
	// reload whose new document never arrives, or an `await` that never
	// settles, still ends the lifecycle. The timer is never cleared: its guard
	// already makes it a no-op once the lifecycle has ended.
	setTimeout( () => {
		if ( currentNavigationId === token && state.navigating ) {
			state.navigating = false;
		}
	}, LIFECYCLE_RELEASE_BOUND );

	// Reload first when the page is not cached, before any state write. This
	// way no consumer effect can run (and throw) before the reload starts.
	if ( ! pages.has( pagePath ) ) {
		reloadAndDischarge( token );
		return;
	}

	try {
		// Clear an identity retained from either a superseded in-flight
		// navigation or a completed navigation while idle. A plain idle
		// traversal leaves a never-written key absent.
		if ( state.initiator !== null && state.initiator !== undefined ) {
			state.initiator = null;
		}

		const page = await pages.get( pagePath );

		// A newer navigation started while the page was loading. It owns the
		// page, the URL and the lifecycle, so this traversal neither renders
		// nor reloads. Nothing may suspend or write to a store between this
		// check and the reload below.
		if ( currentNavigationId !== token ) {
			return;
		}

		// A cached entry that resolved to nothing also reloads. The claim-frame
		// clear above already ran; on this exit, reload comes before the
		// discharge, which writes only what changes.
		if ( ! page ) {
			reloadAndDischarge( token );
			return;
		}

		// Start of the lifecycle. If a `navigate()` call is still in flight,
		// `navigating` is already `true` and the signal dedups the write.
		batch( () => {
			state.navigating = true;
			state.initiator = null;
		} );

		// A `watch()` reacting to that start can start a newer navigation,
		// which then owns the page. Nothing may suspend or write to a store
		// between this check and the render below.
		if ( currentNavigationId !== token ) {
			return;
		}

		// A traversal shows no loading feedback of its own, but it closes the
		// feedback that a navigation which ended without rendering, such as one
		// this traversal superseded, left open.
		const { navigation } = privateState;
		batch( () => {
			state.url = window.location.href;
			if ( navigation.hasStarted ) {
				navigation.hasStarted = false;
				navigation.hasFinished = true;
			}
			renderPage( page );
		} );
		if ( isLoadingAnnounced ) {
			a11ySpeak( 'loaded' );
		}

		// Schedule the end write on the next frame, like `navigate()` does, so
		// directives observe the transition (see the comment on that write).
		// The guard is re-checked inside the callback because a newer
		// navigation may have claimed the token in the meantime.
		if ( currentNavigationId === token ) {
			afterNextFrame( () => {
				if ( currentNavigationId === token ) {
					state.navigating = false;
				}
			} );
		}
	} catch ( error ) {
		// The reload paths above handle their own end writes, so a `finally`
		// here would wrongly end a lifecycle on those exits. Errors are handled
		// here instead: schedule the guarded end write and rethrow at once,
		// with nothing asynchronous in between.
		if ( currentNavigationId === token && state.navigating ) {
			afterNextFrame( () => {
				if ( currentNavigationId === token ) {
					state.navigating = false;
				}
			} );
		}
		throw error;
	}
} );

// Detect router regions with `attachTo` in the initial page. This step should
// be done before the initial page is processed with `preparePage()` so this
// function treats them as regular router regions.
discoverRegions( document ).forEach( ( region ) => {
	const { id, attachTo } = parseRegionAttribute( region );
	if ( attachTo ) {
		initialRegionsToAttach.add( id );
	}
} );

// Initialize the router and cache the initial page using the initial vDOM.
window.document
	.querySelectorAll< HTMLScriptElement >( 'script[type=module][src]' )
	.forEach( ( { src } ) => markScriptModuleAsResolved( src ) );

// Await hydration completion before setting the initial page to ensure initialVdom is populated.
( async () => {
	const initialVdomMap = await initialVdomPromise;
	pages.set(
		getPagePath( window.location.href ),
		Promise.resolve(
			preparePage( getPagePath( window.location.href ), document, {
				vdom: initialVdomMap,
			} )
		)
	);
} )();

// Token that identifies the navigation currently in flight. A navigation
// claims it with `currentNavigationId = ++navigationId` and then guards all
// its lifecycle writes (`state.navigating` and `state.initiator`) with
// `currentNavigationId === token`, so a superseded navigation never writes
// over a newer one. The same check, run after each wait, keeps a superseded
// navigation from rendering its page or falling back to a full page load, and
// run by the 400 ms timer, from showing the loading feedback.
// Whoever claims the token must end the lifecycle on every exit path.
let navigationId = 0;
let currentNavigationId = 0;

// Token of the most recent `actions.navigate()` call. While it is also the
// current token and `state.navigating` is `true`, that call is in flight.
let navigateCallId = 0;

// Whether the router's latest announcement is the loading message. While it
// is, the next navigation that renders its page announces the loaded message,
// whatever its options, so the loading message of a navigation that ended
// without rendering, such as a superseded one, is followed by a single loaded
// message when the visitor's page renders. `a11ySpeak()` keeps it up to date.
let isLoadingAnnounced = false;

let hasLoadedNavigationTextsData = false;
const navigationTexts = {
	loading: 'Loading page, please wait.',
	loaded: 'Page Loaded.',
};

interface Store {
	state: {
		url: string;
		navigation: {
			hasStarted: boolean;
			hasFinished: boolean;
		};
		// Both keys stay `undefined` until the first navigation. See the
		// comment on the store literal below.
		navigating?: boolean;
		initiator?: string | null;
	};
	actions: {
		navigate: (
			href: string,
			options?: NavigateOptions
		) => Promise< void >;
		prefetch: ( url: string, options?: PrefetchOptions ) => Promise< void >;
	};
}

/**
 * Resolves the `initiator` option of `actions.navigate()` into the value
 * published on `state.initiator`.
 *
 * A nonempty string is returned as is; `null` suppresses attribution silently.
 * When the option is omitted, the initiator is derived from
 * whatever directive scope is ambient when the action is called: the id of
 * the closest router region (including the element itself), or `null` when
 * there is none. An unwrapped `watch()` callback contributes no scope, while
 * a `withScope()`-wrapped callback contributes the scope it installed. An
 * empty string or any other invalid value warns when `SCRIPT_DEBUG` is
 * enabled, resolves to `null`, and never derives an initiator.
 *
 * Derivation never throws. It returns `null` for a call made outside any
 * scope, for a scope whose `ref.current` is not an element, and for an
 * element with no enclosing region. There is no `isConnected` check on
 * purpose: a detached element still inside a region reports that region.
 *
 * It must run synchronously at the start of `navigate()`, before any
 * `yield`, because the store proxy only keeps the caller's scope active for
 * the synchronous part of the call. Timer callbacks and awaited
 * continuations run without it.
 *
 * @param declared The raw `options.initiator` value passed to `navigate()`.
 * @return The value to publish on `state.initiator`.
 */
const resolveInitiator = ( declared: unknown ): string | null => {
	if ( typeof declared === 'string' && declared !== '' ) {
		return declared;
	}
	if ( declared === null ) {
		return null;
	}
	if ( declared === undefined ) {
		const scope = getScope();
		const element = scope?.ref?.current;
		if ( typeof element?.closest !== 'function' ) {
			return null;
		}
		const region = element.closest( `[${ regionAttr }]` );
		if ( ! region ) {
			return null;
		}
		return parseRegionId( region.getAttribute( regionAttr ) );
	}
	if ( globalThis.SCRIPT_DEBUG ) {
		warn(
			'The `initiator` option of `actions.navigate()` must be a nonempty string or null. Ignoring the value.'
		);
	}
	return null;
};

const { state: privateState } = store(
	'core/router/private',
	{
		state: {
			navigation: {
				hasStarted: false,
				hasFinished: false,
			},
		},
	},
	{ lock: true }
);

export const { state, actions } = store< Store >( 'core/router', {
	state: {
		// `navigating` and `initiator` are deliberately not declared here.
		// Giving them an idle value would change a tracked signal from
		// `undefined` to a value when the router module lazily loads, which
		// would re-run every watcher already bound to them.
		get navigation() {
			if ( globalThis.SCRIPT_DEBUG ) {
				warn(
					`The usage of state.navigation.{hasStarted|hasFinished} from core/router is deprecated and will stop working in WordPress 7.1.`
				);
			}
			return privateState.navigation;
		},
	},
	actions: {
		/**
		 * Navigates to the specified page.
		 *
		 * This function normalizes the passed href, fetches the page HTML if
		 * needed, and updates any interactive regions whose contents have
		 * changed. It also creates a new entry in the browser session history.
		 *
		 * If another navigation (another call or a back/forward traversal)
		 * starts before this one renders its page, this one is abandoned: it
		 * doesn't render its page, change the session history or fall back to
		 * a full page load.
		 *
		 * @param href                               The page href.
		 * @param [options]                          Options object.
		 * @param [options.force]                    If true, it forces re-fetching the URL.
		 * @param [options.html]                     HTML string to be used instead of fetching the requested URL.
		 * @param [options.replace]                  If true, it replaces the current entry in the browser session history.
		 * @param [options.timeout]                  Time until the navigation is aborted, in milliseconds. Default is 10000.
		 * @param [options.loadingAnimation]         Whether an animation should be shown while navigating. Default to `true`.
		 * @param [options.screenReaderAnnouncement] Whether a message for screen readers should be announced while navigating. Default to `true`.
		 * @param [options.initiator]                Who started the navigation. A nonempty string is used as is; `null` suppresses attribution silently; omitting it derives the value from the directive scope. An empty string or any other invalid value warns when `SCRIPT_DEBUG` is enabled, resolves to `null`, and never derives an initiator.
		 *
		 * @return  Promise that resolves once the navigation is completed or abandoned.
		 */
		*navigate( href: string, options: NavigateOptions = {} ) {
			// Only read the options passed as own properties.
			options = Object.assign( Object.create( null ), options );

			const { clientNavigationDisabled } = getConfig();
			if ( clientNavigationDisabled ) {
				yield forcePageReload( href );
			}

			// Derive the initiator now, before any `yield`, while the caller's
			// scope is still active. An unwrapped `watch()` callback contributes
			// no scope, while a `withScope()`-wrapped callback contributes the
			// scope it installed.
			const initiator = resolveInitiator( options.initiator );

			const pagePath = getPagePath( href );
			const { navigation } = privateState;
			const {
				loadingAnimation = true,
				screenReaderAnnouncement = true,
				timeout = 10000,
			} = options;

			actions.prefetch( pagePath, options );

			// Creates a promise that resolves when the specified timeout ends.
			// The timeout value is 10 seconds by default.
			const timeoutPromise = new Promise< void >( ( resolve ) =>
				setTimeout( resolve, timeout )
			);

			// Claim the lifecycle token. This navigation must end the lifecycle
			// on every exit path; see the `finally` below.
			const token = ++navigationId;
			currentNavigationId = token;
			navigateCallId = token;

			// Doesn't update the navigation status immediately, wait 400 ms.
			// A navigation superseded by then shows no loading feedback.
			const loadingTimeout = setTimeout( () => {
				if ( currentNavigationId !== token ) {
					return;
				}

				if ( loadingAnimation ) {
					navigation.hasStarted = true;
					navigation.hasFinished = false;
				}
				if ( screenReaderAnnouncement ) {
					a11ySpeak( 'loading' );
				}
			}, 400 );

			try {
				// Write both keys in one batch so no watcher sees `navigating`
				// as `true` before `initiator` is set. No token guard is needed:
				// this runs synchronously, before any other navigation can
				// claim the token. Derivation reads whatever scope is ambient at
				// the `navigate()` entry, before this batch begins.
				batch( () => {
					state.navigating = true;
					state.initiator = initiator;
				} );

				const page = yield Promise.race( [
					pages.get( pagePath ),
					timeoutPromise,
				] );

				// Dismisses loading message if it hasn't been added yet.
				clearTimeout( loadingTimeout );

				const canRenderPage =
					page &&
					! page.initialData?.config?.[ 'core/router' ]
						?.clientNavigationDisabled;

				// A navigation that has been superseded does not import the
				// page's script modules.
				if ( canRenderPage && currentNavigationId === token ) {
					yield importScriptModules( page.scriptModules );
				}

				// Another navigation (a `navigate()` call, including one to the
				// same URL, or a back/forward traversal) started while this one
				// was waiting. The newest navigation owns the page, `state.url`,
				// the session history, the document and the loading feedback, so
				// this one neither renders, falls back to a full page load nor
				// touches the feedback, and its promise resolves. Nothing may
				// suspend or write to a store, whose watchers can start a
				// navigation, between this check and the commit or the fallback
				// below.
				if ( currentNavigationId !== token ) {
					return;
				}

				if ( canRenderPage ) {
					// The batch keeps `state.url` and `renderPage()` together so
					// consumers see the URL and the DOM change at once. Derivation
					// reads whatever scope is ambient at the `navigate()` entry.
					batch( () => {
						// Updates the URL in the state.
						state.url = href;

						// Updates the navigation status once the new page rendering
						// has been completed. The animation that a navigation which
						// ended without rendering left running, such as one this
						// navigation superseded, finishes here too, whatever the
						// options.
						if ( loadingAnimation || navigation.hasStarted ) {
							navigation.hasStarted = false;
							navigation.hasFinished = true;
						}

						// Renders the new page.
						renderPage( page );
					} );

					window.history[
						options.replace ? 'replaceState' : 'pushState'
					]( { wpInteractivityId: sessionId }, '', href );

					if ( screenReaderAnnouncement || isLoadingAnnounced ) {
						a11ySpeak( 'loaded' );
					}

					// Scroll to the anchor if exits in the link.
					const { hash } = new URL( href, window.location.href );
					if ( hash ) {
						document.querySelector( hash )?.scrollIntoView();
					}
				} else {
					// `forcePageReload()` never resolves, so the `finally` below
					// never runs if the new document does not arrive. Arm the
					// release timer so `navigating` is still reset. It leaves
					// `initiator` untouched.
					setTimeout( () => {
						if (
							currentNavigationId === token &&
							state.navigating
						) {
							state.navigating = false;
						}
					}, LIFECYCLE_RELEASE_BOUND );
					yield forcePageReload( href );
				}
			} finally {
				// The end write. It runs on the next frame, like every other end
				// write, so the directive runtime's frame scheduler observes the
				// transition; a microtask or a plain `setTimeout` would hide it
				// from directive consumers. The guard is re-checked inside the
				// callback because a second click or a Back press can claim the
				// token before the frame runs.
				//
				// Derivation reads whatever scope is ambient at `navigate()` entry.
				// An unwrapped `watch()` callback contributes no scope, while a
				// `withScope()`-wrapped callback contributes the scope it installed.
				if ( currentNavigationId === token ) {
					afterNextFrame( () => {
						if ( currentNavigationId === token ) {
							state.navigating = false;
						}
					} );
				}
			}
		},

		/**
		 * Prefetches the page with the passed URL.
		 *
		 * The function normalizes the URL and stores internally the fetch
		 * promise, to avoid triggering a second fetch for an ongoing request.
		 *
		 * @param url             The page URL.
		 * @param [options]       Options object.
		 * @param [options.force] Force fetching the URL again.
		 * @param [options.html]  HTML string to be used instead of fetching the requested URL.
		 *
		 * @return  Promise that resolves once the page has been fetched.
		 */
		*prefetch( url: string, options: PrefetchOptions = {} ) {
			// Only read the options passed as own properties.
			options = Object.assign( Object.create( null ), options );

			const { clientNavigationDisabled } = getConfig();
			if ( clientNavigationDisabled ) {
				return;
			}

			const pagePath = getPagePath( url );
			if ( options.force || ! pages.has( pagePath ) ) {
				pages.set(
					pagePath,
					fetchPage( pagePath, { html: options.html } )
				);
			}

			yield pages.get( pagePath );
		},
	},
} );

// Initialize the URL in the state if it hasn't been set yet in the server.
state.url = state.url || window.location.href;

/**
 * Announces a message to screen readers.
 *
 * This is a wrapper around the `@wordpress/a11y` package's `speak` function. It handles importing
 * the package on demand and should be used instead of calling `a11y.speak` directly.
 * It also records whether the latest announcement is the loading message.
 *
 * @param messageKey The message to be announced by assistive technologies.
 */
function a11ySpeak( messageKey: keyof typeof navigationTexts ) {
	isLoadingAnnounced = messageKey === 'loading';

	if ( ! hasLoadedNavigationTextsData ) {
		hasLoadedNavigationTextsData = true;
		const script = document.querySelector(
			'script[id="wp-script-module-data-@wordpress/interactivity-router"]'
		);
		if ( script instanceof HTMLScriptElement ) {
			try {
				const parsed = JSON.parse( script.text );
				if ( typeof parsed?.i18n?.loading === 'string' ) {
					navigationTexts.loading = parsed.i18n.loading;
				}
				if ( typeof parsed?.i18n?.loaded === 'string' ) {
					navigationTexts.loaded = parsed.i18n.loaded;
				}
			} catch {}
		} else {
			// Fallback to localized strings from Interactivity API state.
			// @todo This block is for Core < 6.7.0. Remove when support is dropped.

			// @ts-expect-error `texts` is not part of the typed navigation state.
			if ( state.navigation.texts?.loading ) {
				// @ts-expect-error `texts` is not part of the typed navigation state.
				navigationTexts.loading = state.navigation.texts.loading;
			}
			// @ts-expect-error `texts` is not part of the typed navigation state.
			if ( state.navigation.texts?.loaded ) {
				// @ts-expect-error `texts` is not part of the typed navigation state.
				navigationTexts.loaded = state.navigation.texts.loaded;
			}
		}
	}

	const message = navigationTexts[ messageKey ];

	import( '@wordpress/a11y' ).then(
		( { speak } ) => speak( message ),
		// Ignore failures to load the a11y module.
		() => {}
	);
}
