import {
	Fragment,
	cloneElement,
	h,
	type ContainerNode,
	type VNode,
} from 'preact';
import { Directives, isDirectiveContextProvider } from './hooks';

// Preact's mangled private fields. Keep access here, and verify renderHTML,
// island-root and router integration tests when upgrading Preact.
interface RenderedVNode extends VNode< any > {
	__k?: Array< RenderedVNode | null >;
	__e?: Node | null;
}

export const getRenderedChildren = (
	vnode: VNode< any >
): Array< VNode< any > | null > => ( vnode as RenderedVNode ).__k ?? [];

export const getRenderedRoot = (
	fragment: ContainerNode
): VNode< any > | null | undefined =>
	( fragment as ContainerNode & { __k?: VNode< any > | null } ).__k;

const getFirstRenderedElement = (
	vnode: RenderedVNode | null | undefined
): Element | undefined => {
	if ( ! vnode ) {
		return undefined;
	}
	if ( vnode.__e instanceof Element ) {
		return vnode.__e;
	}
	// Component wrappers (such as `Directives`) have no DOM element of their
	// own; their rendered output is their first element descendant.
	for ( const child of getRenderedChildren( vnode ) ) {
		const element = getFirstRenderedElement( child );
		if ( element ) {
			return element;
		}
	}
	return undefined;
};

const collectRenderedRoots = (
	vnode: RenderedVNode | null | undefined
): Array< RenderedVNode | null > => {
	if ( ! vnode ) {
		return [];
	}
	// Rendering an array wraps it in (possibly nested) fragments. Expand
	// those so every top-level root is accounted for, not just the first.
	if ( vnode.type === Fragment ) {
		return getRenderedChildren( vnode ).flatMap( collectRenderedRoots );
	}
	return [ vnode ];
};

export const getRenderedRootElements = (
	fragment: ContainerNode
): Element[] => {
	const root = getRenderedRoot( fragment ) as
		RenderedVNode | null | undefined;
	if ( ! root ) {
		return [];
	}
	return collectRenderedRoots( root )
		.map( ( vnode ) => getFirstRenderedElement( vnode ) )
		.filter( ( node ): node is Element => node !== undefined );
};

const isSupportedWrapper = ( vnode: VNode< any > ): boolean =>
	vnode.type === Directives ||
	vnode.type === Fragment ||
	isDirectiveContextProvider( vnode.type );

/**
 * Finds a path in the current rendered tree, pruning unrelated DOM branches.
 * Unknown components are opaque, not assumed to forward their children.
 *
 * @param root   The fragment's rendered root.
 * @param target The DOM element to locate.
 * @return The path, or null for an unowned or unsupported target.
 */
export const findPathToElement = (
	root: VNode< any >,
	target: Element
): VNode< any >[] | null => {
	const ancestors = new Set< Node >();
	for ( let node: Node | null = target; node; node = node.parentNode ) {
		ancestors.add( node );
	}
	const reversed: VNode< any >[] = [];
	const walk = ( vnode: RenderedVNode ): boolean => {
		if ( typeof vnode.type === 'string' ) {
			if ( vnode.__e === target ) {
				reversed.push( vnode );
				return true;
			}
			if ( ! vnode.__e || ! ancestors.has( vnode.__e ) ) {
				return false;
			}
		} else if ( ! isSupportedWrapper( vnode ) ) {
			return false;
		}
		for ( const child of getRenderedChildren( vnode ) ) {
			if ( child && walk( child ) ) {
				reversed.push( vnode );
				return true;
			}
		}
		return false;
	};
	// Keep the artificial Fragment only for a renderer driving multiple roots.
	const children = getRenderedChildren( root );
	const treeRoot =
		children.length === 1 && children[ 0 ] ? children[ 0 ] : root;
	return walk( treeRoot ) ? reversed.reverse() : null;
};

/**
 * Rebuilds one node on a validated path, preserving its key and siblings.
 * Missing child slots and unsupported wrappers are rejected, never appended.
 *
 * @param pathNode     The vnode to rebuild.
 * @param child        The replacement for its rendered child.
 * @param childVNode   The previous child at that slot.
 * @param chainElement The rebuilt element for a Directives wrapper.
 * @return The rebuilt vnode, or null if the path cannot be rebuilt.
 */
export const rebuildPathNode = (
	pathNode: VNode< any >,
	child: VNode< any >,
	childVNode: VNode< any >,
	chainElement: VNode< any >
): VNode< any > | null => {
	const props = { ...pathNode.props, key: pathNode.key };
	if ( pathNode.type === Directives ) {
		// Rebuild from the element the wrapper was created with, not from the
		// rendered one: directives mutate the rendered element's props (`on`
		// chains onto an existing handler, `style` writes into the object), so
		// reusing them would stack handlers and freeze style updates.
		return h( Directives, {
			...props,
			element: cloneElement( pathNode.props.element, {
				children: chainElement.props.children,
			} ),
		} );
	}
	if (
		typeof pathNode.type !== 'string' &&
		! isSupportedWrapper( pathNode )
	) {
		return null;
	}
	const children = [ ...getRenderedChildren( pathNode ) ];
	const index = children.indexOf( childVNode );
	if ( index === -1 ) {
		return null;
	}
	children[ index ] = child;
	return h( pathNode.type, { ...props, children } );
};
