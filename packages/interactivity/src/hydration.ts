import {
	hydrate,
	render,
	type ContainerNode,
	type ComponentChild,
} from 'preact';
import { toVdom } from './vdom';
import { createRootFragment, splitTask } from './utils';
import { getRenderedRoot, getRenderedRootElements } from './render-tree';

export const islandAttribute = 'data-wp-interactive';
export const islandSelector = `[${ islandAttribute }]`;

interface IslandRoot {
	fragment: ContainerNode;
	elements: Set< Element >;
}

// A renderer can drive several roots. Keep its aliases together so transfer
// and disposal cannot leave a neighboring root pointing at an old renderer.
const islandRoots = new WeakMap< Element, IslandRoot >();
const islandRootsByFragment = new WeakMap< ContainerNode, IslandRoot >();

const registerRoot = ( node: Element, root: IslandRoot ): void => {
	root.elements.add( node );
	islandRoots.set( node, root );
};

export const getRegionRootFragment = (
	regions: Element | Element[]
): ContainerNode => {
	const region = Array.isArray( regions ) ? regions[ 0 ] : regions;
	if ( ! region.parentElement ) {
		throw Error( 'The passed region should be an element with a parent.' );
	}
	const allRegions = ( [] as Element[] ).concat( regions );
	let root = islandRoots.get( region );
	if ( ! root ) {
		root = {
			fragment: createRootFragment( region.parentElement, regions ),
			elements: new Set(),
		};
		registerRoot( region, root );
		islandRootsByFragment.set( root.fragment, root );
	}
	// A region can join a renderer that was created for an earlier region,
	// for example when it gains `attachTo` later. Register every alias so a
	// later lookup for that alias reuses this renderer.
	for ( const node of allRegions ) {
		if ( ! islandRoots.has( node ) ) {
			registerRoot( node, root );
		}
	}
	return root.fragment;
};

/**
 * Reconciles a renderer's registered roots with the root elements it actually
 * rendered into `fragment`. Regions added after the fragment was created (for
 * example a region that gains `attachTo` on a later navigation) become known
 * to later lookups, and roots the renderer no longer produces are forgotten.
 *
 * @param fragment The root fragment whose rendered roots should be registered.
 */
export const syncRenderedRegionRoots = ( fragment: ContainerNode ): void => {
	const root = islandRootsByFragment.get( fragment );
	if ( ! root ) {
		return;
	}
	const rendered = new Set( getRenderedRootElements( fragment ) );
	for ( const node of [ ...root.elements ] ) {
		if ( ! rendered.has( node ) ) {
			forgetRegion( node );
		}
	}
	for ( const node of rendered ) {
		registerRoot( node, root );
	}
};

// Initial vDOM regions associated with its DOM element.
export const initialVdom = new WeakMap< Element, ComponentChild >();

// Promise that resolves with the populated initialVdom after hydration completes.
let resolveInitialVdom!: ( map: WeakMap< Element, ComponentChild > ) => void;
export const initialVdomPromise = new Promise<
	WeakMap< Element, ComponentChild >
>( ( resolve ) => {
	resolveInitialVdom = resolve;
} );

/**
 * Hydrates a top-level interactive island and records its initial vDOM for
 * the router. Does nothing for an island that was already hydrated or that
 * has an interactive ancestor, whose tree renders it instead.
 *
 * @param node The island element.
 * @param vdom The island's vDOM, if already computed.
 */
export const hydrateRegion = ( node: Element, vdom?: ComponentChild ) => {
	if ( ! canHydrate( node ) ) {
		return;
	}
	const fragment = getRegionRootFragment( node );
	const regionVdom = vdom ?? toVdom( node );
	initialVdom.set( node, regionVdom );
	hydrate( regionVdom, fragment );
};

/**
 * Renders one island in place of a hydrated island through the island's own
 * renderer, so a matching key keeps the element and its state. An unkeyed
 * replacement creates a new element, which inherits the registrations.
 *
 * @param node The hydrated island element.
 * @param vdom The vDOM of the single replacement island.
 */
export const replaceRegion = ( node: Element, vdom: ComponentChild ): void => {
	const fragment = getRegionRootFragment( node );
	const root = islandRoots.get( node )!;
	// Preact removes the old node before inserting the replacement. Move the
	// fragment's insertion point to the old node's current position first:
	// the sibling captured at fragment creation can already be detached by a
	// replacement of a neighboring island.
	(
		fragment as { setInsertionPoint?: ( next: Node | null ) => void }
	 ).setInsertionPoint?.( node.nextSibling );
	render( vdom, fragment );
	forgetRegion( node );
	for ( const replacement of getRenderedRootElements( fragment ) ) {
		registerRoot( replacement, root );
		initialVdom.set( replacement, toVdom( replacement ) );
	}
};

/**
 * Disposes the rendered islands inside `container`.
 *
 * One renderer can drive aliases outside `container`. A whole-renderer
 * teardown is only safe when every alias is inside the container, so disposal
 * is refused atomically when a renderer is only partly inside: forgetting the
 * inside aliases without unmounting them would leave the renderer pointing at
 * detached DOM once the caller removes those elements.
 *
 * @param container The element whose islands should be disposed.
 * @return Whether disposal happened (or nothing needed disposing).
 */
export const disposeRegions = ( container: Element ): boolean => {
	const inside = new Set< Element >(
		container.querySelectorAll( islandSelector )
	);
	if ( container.matches( islandSelector ) ) {
		inside.add( container );
	}
	const roots = new Set< IslandRoot >();
	for ( const node of inside ) {
		const root = islandRoots.get( node );
		if ( root && getRenderedRoot( root.fragment ) ) {
			roots.add( root );
		}
	}
	for ( const root of roots ) {
		if ( [ ...root.elements ].some( ( node ) => ! inside.has( node ) ) ) {
			return false;
		}
	}
	for ( const root of roots ) {
		render( null, root.fragment );
		for ( const node of [ ...root.elements ] ) {
			forgetRegion( node );
		}
	}
	return true;
};

// Drops every registration of an island whose renderer no longer drives it.
const forgetRegion = ( node: Element ): void => {
	islandRoots.get( node )?.elements.delete( node );
	islandRoots.delete( node );
	initialVdom.delete( node );
};

/**
 * Hydrates the document's top-level interactive islands and initializes the
 * router's initial vDOM. Islands without an interactive ancestor are selected
 * before any hydration can change the document. Nested islands run only as part
 * of their outer island's tree.
 *
 * @return A promise that resolves once all eligible islands are hydrated.
 */
export const hydrateRegions = async () => {
	const nodes = document.querySelectorAll(
		`${ islandSelector }:not(${ islandSelector } ${ islandSelector })`
	);

	// The document can change during either yield, so eligibility is checked
	// before parsing and again, inside `hydrateRegion`, after the second one.
	for ( const node of nodes ) {
		await splitTask();
		if ( ! node.isConnected || ! canHydrate( node ) ) {
			continue;
		}
		const vdom = toVdom( node );
		await splitTask();
		if ( node.isConnected ) {
			hydrateRegion( node, vdom );
		}
	}

	// Resolve the promise with the fully populated initialVdom after all regions are hydrated.
	resolveInitialVdom( initialVdom );
};

const canHydrate = ( node: Element ): boolean => {
	const root = islandRoots.get( node );
	// A prepared fragment is not yet hydrated. Conversely, a tree rendered
	// directly by the router already owns its islands and must not hydrate again.
	return (
		! ( root && getRenderedRoot( root.fragment ) ) &&
		getTreeIsland( node ) === node
	);
};

/**
 * Returns the outermost `data-wp-interactive` element at or above `element`:
 * the island whose renderer owns the element, because nested islands render
 * as part of their outer island's tree. Returns `null` if there is none.
 *
 * @param element The element to locate.
 * @return The outermost island element, or `null`.
 */
export const getTreeIsland = ( element: Element ): Element | null => {
	let island = element.closest( islandSelector );
	while ( island ) {
		// `closest()` includes the element it starts at, so start from the
		// parent to find the nearest island strictly outside this one.
		const outer = island.parentElement?.closest( islandSelector ) ?? null;
		if ( ! outer ) {
			return island;
		}
		island = outer;
	}
	return null;
};
