import {
	cloneElement,
	h,
	render,
	type ComponentChild,
	type ContainerNode,
} from 'preact';
import { getInteractiveNamespace, parseDirectiveValue, toVdom } from './vdom';
import { Directives, isDefaultDirectiveSuffix } from './hooks';
import {
	disposeRegions,
	getRegionRootFragment,
	getTreeIsland,
	hydrateRegion,
	islandAttribute,
	islandSelector,
	replaceRegion,
} from './hydration';
import { getRegionId, updateRegion } from './directives/router-region';
import { warn } from './utils';

/**
 * Tree-first dynamic content rendering.
 *
 * The island's Preact tree is the single source of truth: new content is
 * parsed to vdom (detached) and spliced into the tree, then `render()` diffs
 * it in. The DOM is created by Preact — never adopted after the fact — so
 * component state survives re-renders and removed content unmounts cleanly.
 * The splice rebuilds the path from the root to the insertion point,
 * sharing other vnodes by reference for Preact's `_original` bailout, and
 * copies the child arrays along that path.
 */

export type RenderHTMLMode =
	'append' | 'prepend' | 'before' | 'after' | 'inner' | 'replace';

// Preact internal property accessor: `__k` is a vnode's rendered children
// (`__e`, read in getPathTo, is its DOM node). These are private Preact
// fields, so a Preact upgrade must re-run render-tree-first and
// island-root-operations, and the router's router-fragments and
// router-replacement-cache tests.
const vdomChildren = ( vnode: any ): any[] => vnode?.__k ?? [];

// A rendered container (fragment) stores Preact's root Fragment vnode on the
// same property, and that Fragment always has exactly one child: the island's
// vnode, or a Fragment for the array of regions the router attaches to one
// parent.
const getTreeRoot = ( fragment: any ): any => fragment?.__k?.__k?.[ 0 ] ?? null;

// Synthetic-key counter (see spliceIntoTree): monotonically increasing so
// successive splices never collide. The prefix is chosen to avoid collisions
// with the `data-wp-key` values callers normally use; explicit keys are
// caller-owned and are not checked against it.
let syntheticKeyId = 0;
const syntheticKeyPrefix = 'wpiapi-synthetic-';

/**
 * Finds the path of vnodes from the tree root down to the vnode that
 * rendered `target` (root → container, inclusive) by walking the current
 * rendered tree. Element vnodes are only entered when their DOM node is an
 * ancestor of `target`; component vnodes (Directives, Provider, Fragment)
 * have no DOM node of their own and are always entered, so a wide branch of
 * wrappers is visited in full. Nothing is recorded during regular renders.
 *
 * Because the walk starts at the current root, an element that is in the
 * DOM but not in the tree (e.g. removed by a splice and re-inserted with
 * raw DOM calls) is never found.
 *
 * @param root   The tree root vnode (the island vnode).
 * @param target The container element.
 * @return The path of vnodes from the root to the container, or `null`.
 */
const getPathTo = ( root: any, target: Element ): any[] | null => {
	const ancestors = new Set< Node >();
	for ( let node: Node | null = target; node; node = node.parentNode ) {
		ancestors.add( node );
	}
	const reversed: any[] = [];
	const walk = ( vnode: any ): boolean => {
		if ( typeof vnode.type === 'string' ) {
			if ( vnode.__e === target ) {
				reversed.push( vnode );
				return true;
			}
			if ( ! ancestors.has( vnode.__e ) ) {
				return false;
			}
		} else if ( typeof vnode.type !== 'function' ) {
			// Text vnodes.
			return false;
		}
		for ( const child of vdomChildren( vnode ) ) {
			if ( child && walk( child ) ) {
				reversed.push( vnode );
				return true;
			}
		}
		return false;
	};
	return walk( root ) ? reversed.reverse() : null;
};

/**
 * Rebuilds a vnode on the path to the insertion point.
 *
 * - `Directives` wrappers: recreated with the rebuilt element as their
 *   `element` prop — re-running the component re-wraps it in the directive /
 *   Provider chain, propagating the change.
 * - Elements and other components (only transparent pass-through wrappers
 *   such as `Provider` or `Fragment` are expected): recreated with the
 *   rebuilt vnode in place of the original one among their children.
 *
 * @param pathNode     The vnode to rebuild.
 * @param child        The rebuilt vnode occupying this node's child slot.
 * @param childVNode   The ORIGINAL vnode at that slot (to locate its index —
 *                     siblings must survive the rebuild).
 * @param chainElement The rebuild of the deepest string vnode in this node's
 *                     rendered chain (the `element` prop for Directives).
 * @return The rebuilt vnode.
 */
const rebuildPathNode = (
	pathNode: any,
	child: any,
	childVNode: any,
	chainElement: any
): any => {
	// The key must be carried over explicitly (preact reads it only from
	// props.key, and the original key lives on the vnode itself, not in
	// props): a keyed node on the path that loses its key cannot match the
	// old keyed vnode, so it would remount — re-running its data-wp-init
	// and resetting its context.
	const propsWithKey = { ...pathNode.props, key: pathNode.key };
	if ( pathNode.type === Directives ) {
		// Rebuild from the element the wrapper was created with, not from the
		// rendered one: directives mutate the rendered element's props (`on`
		// chains onto an existing handler, `style` writes into the object), so
		// reusing them would stack handlers and freeze style updates.
		return h( Directives, {
			...propsWithKey,
			element: cloneElement( pathNode.props.element, {
				children: chainElement.props.children,
			} ),
		} );
	}
	// Replace only the child slot occupied by the rebuilt vnode: the node's
	// siblings must survive the rebuild.
	const children = vdomChildren( pathNode ).map( ( previousChild ) =>
		previousChild === childVNode ? child : previousChild
	);
	return h( pathNode.type, { ...propsWithKey, children } );
};

/**
 * Locates (and if needed hydrates) the island tree, then splices the new
 * vnodes into it at the mode described by `mode` relative to `container`,
 * and renders the rebuilt tree.
 *
 * @param island    The island whose tree receives the splice.
 * @param container The element the mode is relative to.
 * @param mode      Insert mode.
 * @param newVdoms  The vnodes to insert.
 * @return Whether the content was rendered (`false` when a guard warned).
 */
const spliceIntoTree = (
	island: Element,
	container: Element,
	mode: RenderHTMLMode,
	newVdoms: ComponentChild[]
): boolean => {
	// Key the new top-level vnodes (the direct children of the container).
	// A user `data-wp-key` wins, then a unique
	// synthetic key so the new item mounts fresh instead of being matched
	// by position with an existing item. That covers the index-shifting
	// modes and the `inner`/`replace` swaps, where positional reuse would
	// keep the old item's state, client context and init. Only `append`
	// needs no synthetic key: its new items land after every existing one.
	// Text nodes are plain strings and are skipped.
	// Absorbing a new item into an existing one would swallow the new item's
	// data-wp-init, re-run the existing item's, and keep its client context,
	// because data-wp-context merges new values without overwriting
	// existing keys.
	if ( mode !== 'append' ) {
		for ( const vdom of newVdoms as any[] ) {
			// Nullish on purpose: vnodes carry a `null` or `undefined` key.
			// eslint-disable-next-line eqeqeq
			if ( vdom && typeof vdom === 'object' && vdom.key == null ) {
				vdom.key = syntheticKeyPrefix + ( syntheticKeyId += 1 );
			}
		}
	}

	const fragment = getRegionRootFragment( [ island ] ) as any;
	let treeRoot = getTreeRoot( fragment );
	if ( ! treeRoot ) {
		// The island has no tree yet (not hydrated): adopt the existing DOM —
		// the only sanctioned adoption path, a fragment's first render. Going
		// through `hydrateRegion` marks the island as hydrated, so
		// `hydrateRegions` skips it instead of hydrating it a second time.
		hydrateRegion( island );
		treeRoot = getTreeRoot( fragment );
	}
	if ( ! treeRoot ) {
		warn(
			'renderHTML(): the island tree could not be found. Is the island hydrated?'
		);
		return false;
	}

	const path = getPathTo( treeRoot, container );
	if ( ! path || path.length === 0 ) {
		warn(
			'renderHTML(): the container could not be located in the island tree. Is it inside a data-wp-each list, a template, or content owned by data-wp-html?'
		);
		return false;
	}

	// A `data-wp-each` list renders its items from its template on every
	// render, so markup spliced into, beside or in place of an item would not
	// stay. The internal `each-child` marker identifies those items; the
	// template element itself is never an insertion target. A unique-ID
	// `each` entry is ignored by the directive, so it does not own content.
	if (
		path.some(
			( node ) =>
				node.type === Directives &&
				( ( node.props.element?.type === 'template' &&
					node.props.directives?.each?.some(
						( entry ) =>
							isDefaultDirectiveSuffix( entry ) &&
							! entry.uniqueId
					) ) ||
					node.props.directives?.[ 'each-child' ]?.some(
						isDefaultDirectiveSuffix
					) )
		)
	) {
		warn(
			'renderHTML(): the container is an item of a data-wp-each list, which renders its items from its template. Update the list state instead, or use a container outside the list.'
		);
		return false;
	}

	// Every mode splices `newVdoms` into the rendered children of one path
	// node: the container itself for `inner`/`append`/`prepend`, its parent
	// for `before`/`after`/`replace`.
	let parentIdx = path.length - 1;
	let start: number;
	let deleteCount = 0;
	if ( mode === 'inner' || mode === 'append' || mode === 'prepend' ) {
		if (
			path.some(
				( node ) =>
					node.type === Directives &&
					node.props.directives?.text?.some(
						( entry ) =>
							isDefaultDirectiveSuffix( entry ) &&
							! entry.uniqueId
					)
			)
		) {
			warn(
				'renderHTML(): data-wp-text owns the container\u2019s content. Update the value data-wp-text reads, or replace the element itself.'
			);
			return false;
		}
		// `toVdom` gives an element whose children `data-wp-html` owns
		// `dangerouslySetInnerHTML` instead of child vnodes, so Preact would
		// ignore spliced children. `data-wp-text` replaces the children on
		// every render, and only applies the attribute without a suffix or
		// unique ID.
		if (
			path[ parentIdx ].props?.dangerouslySetInnerHTML ||
			container.hasAttribute( 'data-wp-text' )
		) {
			warn(
				'renderHTML(): the container is inside content owned by data-wp-html or data-wp-text, which renderHTML cannot change. Use a container outside it, or update the value the directive reads.'
			);
			return false;
		}
		const count = vdomChildren( path[ parentIdx ] ).length;
		start = mode === 'append' ? count : 0;
		deleteCount = mode === 'inner' ? count : 0;
	} else {
		// Climb past component wrappers (Directives/Provider): a
		// directive-wrapped element is rendered alone by its chain, so its
		// siblings live at the chain root's position.
		let anchorIdx = path.length - 1;
		while (
			anchorIdx > 0 &&
			typeof path[ anchorIdx - 1 ].type === 'function'
		) {
			anchorIdx -= 1;
		}
		if ( anchorIdx === 0 ) {
			// The container is the island root, which renderHTML() sends
			// here only to be replaced by exactly one island.
			replaceRegion( island, newVdoms[ 0 ] );
			return true;
		}
		parentIdx = anchorIdx - 1;
		// The write lands beside the anchor; a text or HTML owner at or
		// above it re-renders those siblings away. The container itself
		// may own its children, but its siblings are outside it.
		if (
			path
				.slice( 0, anchorIdx )
				.some(
					( node ) =>
						node.type === Directives &&
						node.props.directives?.text?.some(
							( entry ) =>
								isDefaultDirectiveSuffix( entry ) &&
								! entry.uniqueId
						)
				) ||
			path[ parentIdx ].props?.dangerouslySetInnerHTML
		) {
			warn(
				'renderHTML(): the container is inside content owned by data-wp-html or data-wp-text, which renderHTML cannot change. Use a container outside it, or update the value the directive reads.'
			);
			return false;
		}
		const idx = vdomChildren( path[ parentIdx ] ).indexOf(
			path[ anchorIdx ]
		);
		start = mode === 'after' ? idx + 1 : idx;
		deleteCount = mode === 'replace' ? 1 : 0;
	}

	const parent = path[ parentIdx ];
	const children = [ ...vdomChildren( parent ) ];
	children.splice( start, deleteCount, ...newVdoms );
	let current = h( parent.type, {
		...parent.props,
		key: parent.key,
		children,
	} );
	let chainElement = current;

	// Rebuild the path from the insertion point up to the root. When the
	// rebuild passes a region's `router-region` Directives level, mirror the
	// rebuilt region content into the signal BEFORE the render — otherwise
	// the wrapper's re-render re-reads the stale signal and reverts the
	// splice. Only navigated regions hold their content in the signal:
	// `updateRegion` leaves server-rendered (`undefined`) and hidden (`null`)
	// regions alone.
	for ( let i = parentIdx - 1; i >= 0; i-- ) {
		if (
			path[ i ].type === Directives &&
			path[ i ].props?.priorityLevels?.[ 0 ]?.includes( 'router-region' )
		) {
			const entry = path[ i ].props.directives?.[ 'router-region' ]?.find(
				isDefaultDirectiveSuffix
			);
			const regionId = entry && ! entry.uniqueId && getRegionId( entry );
			if ( regionId ) {
				updateRegion( regionId, current );
			}
		}
		current = rebuildPathNode(
			path[ i ],
			current,
			path[ i + 1 ],
			chainElement
		);
		if ( typeof path[ i ].type === 'string' ) {
			chainElement = current;
		}
	}
	render( current, fragment as ContainerNode );
	return true;
};

/**
 * Reports whether an element carries a directive that makes the parser
 * discard its `data-wp-html` binding, so its children stay editable.
 *
 * @param element The element to inspect.
 * @return Whether another directive conflicts with `data-wp-html`.
 */
const conflictsWithHtml = ( element: Element ): boolean =>
	element
		.getAttributeNames()
		.some( ( name ) =>
			[ 'text', 'each', 'router-region' ].some(
				( prefix ) =>
					name === `data-wp-${ prefix }` ||
					name.startsWith( `data-wp-${ prefix }--` )
			)
		);

/**
 * Checks a parsed tree for inline event handler attributes. A nested
 * `<template>` stores its content in a separate document fragment, so
 * `querySelectorAll()` does not descend into it.
 *
 * @param root The fragment or element to scan.
 * @return Whether the tree contains an inline handler.
 */
const hasInlineHandler = ( root: ParentNode ): boolean => {
	for ( const element of Array.from( root.querySelectorAll( '*' ) ) ) {
		if (
			element
				.getAttributeNames()
				.some( ( name ) => name.startsWith( 'on' ) ) ||
			( element instanceof HTMLTemplateElement &&
				hasInlineHandler( element.content ) )
		) {
			return true;
		}
	}
	return false;
};

/**
 * Renders an HTML string into the live DOM, processing all Interactivity API
 * directives on it. The markup is commonly server-rendered — e.g. a fragment
 * fetched from a REST endpoint.
 *
 * The HTML is parsed DETACHED and spliced into the container's island tree,
 * so Preact creates the elements itself: the tree stays the single source of
 * truth, component state is preserved across re-renders, and content removed
 * by a later `inner`/`replace` swap unmounts cleanly (listeners cleaned up).
 *
 * ```js
 * import { renderHTML } from '@wordpress/interactivity';
 *
 * const res = await fetch( '/wp-json/my-plugin/v1/cards' );
 * renderHTML( '#feed', await res.text() );
 * ```
 *
 * The container can be an element or a CSS selector (no match → throw) and
 * can be inside an island (`[data-wp-interactive]`), carry its own
 * `data-wp-interactive`, or receive markup containing islands. At an island
 * root, `before` and `after` are rejected. `replace` requires exactly one
 * `data-wp-interactive` element (whitespace and comments aside); `append`,
 * `prepend` and `inner` edit the root's children. A matching `data-wp-key`
 * keeps its element and state. To insert beside an island or replace it with
 * other markup, target its parent.
 * Router regions ARE supported — the region signal is written
 * through from the spliced tree. Unsupported (warn + no-op): items of a
 * `data-wp-each` list and their content, `<template>` elements, the
 * content of a `data-wp-html` element, the children of a `data-wp-text`
 * element, and markup with inline event handler attributes such as
 * `onclick` (use `data-wp-on` instead).
 *
 * List identity uses explicit `data-wp-key` attributes across hydration,
 * insertion and navigation. An `id` is not a key. In every mode except
 * `append`, unkeyed inserted items receive unique synthetic keys so that
 * replacement content mounts fresh and insertion preserves existing items.
 * Keys preserve identity during reconciliation; they do not deduplicate deliveries.
 *
 * @param container    The element the parsed HTML is inserted into, or a CSS
 *                     selector for it (resolved via `document.querySelector`).
 * @param html         The trusted HTML string. It is not sanitized.
 * @param options      Options.
 * @param options.mode Where to insert the parsed elements:
 *                     - `append`: as the container's last children (default)
 *                     - `prepend`: as the container's first children
 *                     - `before`: as siblings immediately before the container
 *                     - `after`: as siblings immediately after the container
 *                     - `inner`: replace the container's children
 *                     - `replace`: replace the container itself
 * @return Whether the operation was accepted, including an accepted no-op.
 *         `false` means a guard rejected the call (no island, a container
 *         that is not in the document or is unsupported, or an unsupported
 *         mode); the reason is logged to the console the first time it
 *         occurs when `SCRIPT_DEBUG` is enabled.
 */
export function renderHTML(
	container: Element | string,
	html: string,
	{
		mode = 'append',
	}: {
		mode?: RenderHTMLMode;
	} = {}
): boolean {
	// Resolve a CSS selector to its element, if one was passed. A missing
	// match is an error in the caller's selector, so it throws even when the
	// mode is also invalid.
	const containerElement =
		typeof container === 'string'
			? document.querySelector( container )
			: container;
	if ( ! containerElement ) {
		throw new Error(
			`renderHTML(): no element found for selector "${ container }".`
		);
	}
	if (
		! [
			'append',
			'prepend',
			'before',
			'after',
			'inner',
			'replace',
		].includes( mode )
	) {
		warn(
			`renderHTML(): unsupported mode ${ String( mode ) }. Use append, prepend, before, after, inner or replace.`
		);
		return false;
	}
	// A response can arrive after its target left the document.
	if ( ! containerElement.isConnected ) {
		warn( 'renderHTML(): the container is not in the document.' );
		return false;
	}
	if ( containerElement.localName === 'template' ) {
		warn( 'renderHTML(): template elements are not supported containers.' );
		return false;
	}
	if (
		( mode === 'inner' || mode === 'replace' ) &&
		( ( mode === 'replace' &&
			containerElement.hasAttribute( 'data-wp-router-region' ) ) ||
			containerElement.querySelector( '[data-wp-router-region]' ) )
	) {
		warn(
			'renderHTML(): this operation would remove a router region. Update the region’s contents with inner, or use router navigation to remove it.'
		);
		return false;
	}
	const island = getTreeIsland( containerElement );
	if (
		containerElement === island &&
		( mode === 'before' || mode === 'after' )
	) {
		warn(
			'renderHTML(): cannot insert before/after the island root. Target its parent element instead.'
		);
		return false;
	}

	// Ownership checks that need only the raw DOM run before an unhydrated
	// island is adopted. The tree-dependent checks in spliceIntoTree would
	// otherwise fire data-wp-init, data-wp-watch and listeners before a
	// rejected call returns false. Sibling modes write into the parent's
	// children, so the container itself may own an element there.
	const owner =
		mode === 'inner' || mode === 'append' || mode === 'prepend'
			? containerElement
			: containerElement.parentElement;
	const htmlOwner = owner?.closest( '[data-wp-html]' );
	if (
		owner?.closest( '[data-wp-text]' ) ||
		( htmlOwner && ! conflictsWithHtml( htmlOwner ) )
	) {
		warn(
			'renderHTML(): the container is inside content owned by data-wp-html or data-wp-text, which renderHTML cannot change. Use a container outside it, or update the value the directive reads.'
		);
		return false;
	}
	if (
		containerElement.closest( 'template[data-wp-each]' ) ||
		containerElement.closest( '[data-wp-each-child]' )
	) {
		warn(
			'renderHTML(): the container is an item of a data-wp-each list, which renders its items from its template. Update the list state instead, or use a container outside the list.'
		);
		return false;
	}

	// Use a `<template>` to parse the HTML into nodes (same as the browser
	// would) without triggering side effects like image loading. Use
	// `childNodes` (not `children`) so text nodes in mixed content are
	// preserved instead of silently dropped.
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	const nodes = Array.from( template.content.childNodes ) as Array<
		Element | Text
	>;
	// Preact treats every prop whose name starts with `on` as an event
	// listener and throws while rendering one whose value is a string.
	if ( hasInlineHandler( template.content ) ) {
		warn(
			'renderHTML(): inline event handler attributes such as onclick are not supported. Use data-wp-on instead.'
		);
		return false;
	}
	if ( ! island ) {
		// No island around the container. If the HTML itself carries
		// interactive islands, adopt them: place the parsed nodes per `mode`
		// (raw DOM — no tree yet) and hydrate each outermost island via the
		// sanctioned first-render path (same as `hydrateRegions`). Islands
		// may sit at the top level or inside plain wrappers; nested islands
		// belong to their outer island's tree. Otherwise warn + no-op.
		const htmlIslands = nodes.flatMap( ( node ) => {
			if ( ! ( node instanceof Element ) ) {
				return [];
			}
			if ( node.hasAttribute( islandAttribute ) ) {
				return [ node ];
			}
			return Array.from( node.querySelectorAll( islandSelector ) ).filter(
				( element ) => getTreeIsland( element ) === element
			);
		} );
		if ( ! htmlIslands.length ) {
			warn(
				'renderHTML(): no interactive island found for the container. The container must be inside a [data-wp-interactive] subtree or have its own data-wp-interactive attribute.'
			);
			return false;
		}
		// The mode name IS the native DOM insertion method, except `inner`
		// (`replaceChildren`) and `replace` (`replaceWith`).
		const placementMethod: Record<
			RenderHTMLMode,
			| 'append'
			| 'prepend'
			| 'before'
			| 'after'
			| 'replaceWith'
			| 'replaceChildren'
		> = {
			append: 'append',
			prepend: 'prepend',
			before: 'before',
			after: 'after',
			inner: 'replaceChildren',
			replace: 'replaceWith',
		};
		if ( mode === 'inner' || mode === 'replace' ) {
			disposeRegions( containerElement );
		}
		containerElement[ placementMethod[ mode ] ]( ...nodes );
		for ( const htmlIsland of htmlIslands ) {
			hydrateRegion( htmlIsland );
		}
		return true;
	}

	// Inside an island, empty HTML has nothing to insert, but `inner` still
	// clears a container below the root and `replace` still removes it (like
	// `innerHTML = ''` and `remove()`), e.g. for a server response that
	// clears a list. An island root requires one interactive element for
	// `replace`. Outside an island, the guard above already rejected it.
	if ( ! nodes.length && mode !== 'inner' && mode !== 'replace' ) {
		// An accepted empty no-op skips the ownership warnings below: no
		// content is written, so there is nothing to warn about.
		return true;
	}

	// One renderer drives one island root, so the only operation at a root is
	// replacing it with exactly one island. Whitespace-only text and comments
	// do not count as content. The router renders the regions it attaches to
	// one parent through one shared renderer, so those roots cannot be
	// replaced one at a time.
	if ( containerElement === island && mode === 'replace' ) {
		// `createRootFragment` lists the regions a fragment was created for.
		// Creating it here is intentional: spliceIntoTree reuses the same
		// fragment when the replacement is accepted.
		const fragment = getRegionRootFragment( island ) as any;
		if ( fragment.childNodes.length > 1 ) {
			warn(
				'renderHTML(): this island root shares its renderer with neighboring roots, so it cannot be replaced on its own. Target its parent element instead.'
			);
			return false;
		}
		const significantNodes = nodes.filter(
			( node ) =>
				node instanceof Element ||
				( node.nodeType === Node.TEXT_NODE &&
					node.textContent?.trim() !== '' )
		);
		const [ replacement ] = significantNodes;
		if (
			significantNodes.length !== 1 ||
			! ( replacement instanceof Element ) ||
			! replacement.hasAttribute( islandAttribute )
		) {
			warn(
				'renderHTML(): an island root can only be replaced by exactly one data-wp-interactive element. To replace it with other markup, target its parent element.'
			);
			return false;
		}
		return spliceIntoTree( island, containerElement, mode, [
			toVdom( replacement ),
		] );
	}

	// Build the vdom DETACHED, inheriting the NEAREST island's namespace so
	// directives on the new content resolve against the right store (a
	// container inside a nested island resolves the nested namespace, even
	// though the content is spliced into the OUTER island's tree).
	const namespaceContainer =
		mode === 'before' || mode === 'after' || mode === 'replace'
			? containerElement.parentElement
			: containerElement;
	const namespaceIsland = namespaceContainer?.closest( islandSelector );
	const namespace = namespaceIsland
		? getInteractiveNamespace(
				parseDirectiveValue(
					namespaceIsland.getAttribute( islandAttribute ) ?? ''
				).value
			)
		: null;
	const vdoms = nodes.map( ( node ) => toVdom( node, namespace ) );

	return spliceIntoTree( island, containerElement, mode, vdoms );
}
