import { cloneElement, type VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { signal, type Signal } from '@preact/signals';
import {
	directive,
	isDefaultDirectiveSuffix,
	type DirectiveEntry,
} from '../hooks';
import { getScope, navigationContextSignal } from '../scopes';
import { navigationSignal } from '../utils';
import {
	warnSuffixNotSupported,
	warnUniqueIdNotSupported,
} from './utils/warnings';

/**
 * Relates each router region with its current vDOM content. Used by the
 * `router-region` directive.
 *
 * Keys are router region IDs, and values are signals with the corresponding
 * VNode rendered inside. If the value is `null`, that means the regions should
 * not be rendered. If the value is `undefined`, the region is already contained
 * inside another router region and does not need to change its children.
 */
export const routerRegions = new Map<
	string,
	Signal< VNode | null | undefined >
>();

/**
 * Returns the region ID of a `router-region` directive entry: the value
 * itself when it is a string, or its `id` property.
 *
 * @param entry The directive entry.
 * @return The region ID.
 */
export const getRegionId = ( entry: DirectiveEntry ): string | undefined =>
	typeof entry.value === 'string' ? entry.value : ( entry.value as any )?.id;

// Content written by `updateRegion`, which keeps the page's server context.
const updatedContents = new WeakSet< VNode >();

/**
 * Replaces the content of a region the router has navigated, without
 * treating the change as a navigation: the server context is kept. Regions
 * still showing their server-rendered content, and hidden regions, are left
 * alone, because their content is not held in the region's signal.
 *
 * @param regionId The region ID.
 * @param content  The new content, in the shape the router stores.
 * @return Whether the region's content was replaced.
 */
export const updateRegion = ( regionId: string, content: VNode ): boolean => {
	const region = routerRegions.get( regionId );
	if ( ! region?.peek() ) {
		return false;
	}
	region.value = content;
	return true;
};

// data-wp-router-region — Router region management.
directive(
	'router-region',
	( { directives: { 'router-region': routerRegion } } ) => {
		const entry = routerRegion.find( isDefaultDirectiveSuffix );
		if ( ! entry ) {
			return undefined;
		}

		if ( entry.suffix ) {
			if ( globalThis.SCRIPT_DEBUG ) {
				warnSuffixNotSupported( 'router-region', entry.suffix );
			}
			return undefined;
		}

		if ( entry.uniqueId ) {
			if ( globalThis.SCRIPT_DEBUG ) {
				warnUniqueIdNotSupported( 'router-region', entry.uniqueId );
			}
			return undefined;
		}

		const regionId = getRegionId( entry );
		if ( regionId === undefined ) {
			return undefined;
		}

		if ( ! routerRegions.has( regionId ) ) {
			routerRegions.set( regionId, signal() );
		}

		// Get the content of this router region.
		const vdom = routerRegions.get( regionId )!.value;

		// A navigation advances this signal; local renderHTML edits do not.
		// Invalidate the server context once per region and navigation, after
		// the directive data-wp-context has evaluated the new value.
		const generation = navigationSignal.value;
		const acknowledged = useRef< number | undefined >( undefined );
		useLayoutEffect( () => {
			if (
				vdom &&
				typeof vdom.type !== 'string' &&
				acknowledged.current !== generation
			) {
				acknowledged.current = generation;
				navigationContextSignal.value =
					navigationContextSignal.peek() + 1;
			}
		}, [ vdom, generation ] );

		if ( vdom && typeof vdom.type !== 'string' ) {
			// The scope needs to be injected.
			const previousScope = getScope();
			return cloneElement( vdom, { previousScope } );
		}
		return vdom;
	},
	{ priority: 1 }
);
