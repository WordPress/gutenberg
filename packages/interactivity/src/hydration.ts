import {
	hydrate,
	render,
	type ContainerNode,
	type ComponentChild,
} from 'preact';
import { toVdom } from './vdom';
import { createRootFragment, splitTask } from './utils';

export const islandAttribute = 'data-wp-interactive';
export const islandSelector = `[${ islandAttribute }]`;

// Keep the same root fragment for each interactive region node. A fragment
// created for several regions is recorded under each of them, so a lookup from
// any of those regions finds the renderer that drives it.
const regionRootFragments = new WeakMap();
export const getRegionRootFragment = (
	regions: Element | Element[]
): ContainerNode => {
	const region = Array.isArray( regions ) ? regions[ 0 ] : regions;
	if ( ! region.parentElement ) {
		throw Error( 'The passed region should be an element with a parent.' );
	}
	if ( ! regionRootFragments.has( region ) ) {
		const fragment = createRootFragment( region.parentElement, regions );
		for ( const node of ( [] as Element[] ).concat( regions ) ) {
			regionRootFragments.set( node, fragment );
		}
	}
	return regionRootFragments.get( region );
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

// Top-level islands that were already hydrated, either by `hydrateRegions` or
// on demand (e.g. `renderHTML` targeting an island before `hydrateRegions`
// reached it).
const hydratedRegions = new WeakSet< Element >();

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
	hydratedRegions.add( node );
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
	const parent = node.parentElement!;
	const previous = node.previousSibling;
	// Preact removes the old node before inserting the replacement. Move the
	// fragment's insertion point to the old node's current position first:
	// the sibling captured at fragment creation can already be detached by a
	// replacement of a neighboring island.
	(
		fragment as { setInsertionPoint?: ( next: Node | null ) => void }
	 ).setInsertionPoint?.( node.nextSibling );
	render( vdom, fragment );
	forgetRegion( node );
	const replacement = previous ? previous.nextSibling : parent.firstChild;
	if ( replacement instanceof Element ) {
		regionRootFragments.set( replacement, fragment );
		hydratedRegions.add( replacement );
		initialVdom.set( replacement, toVdom( replacement ) );
	}
};

export const disposeRegions = ( container: Element ): void => {
	for ( const node of container.querySelectorAll( islandSelector ) ) {
		const fragment = regionRootFragments.get( node );
		if ( fragment && hydratedRegions.has( node ) ) {
			render( null, fragment );
			forgetRegion( node );
		}
	}
};

// Drops every registration of an island whose renderer no longer drives it.
const forgetRegion = ( node: Element ): void => {
	regionRootFragments.delete( node );
	hydratedRegions.delete( node );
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

const canHydrate = ( node: Element ): boolean =>
	! hydratedRegions.has( node ) && getTreeIsland( node ) === node;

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
