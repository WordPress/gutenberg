/**
 * Router URL ordering probes — commit the destination DOM before publishing
 * `state.url`. A watcher reacting to the URL must see the destination region.
 *
 * These probes share one module registry, so each uses a distinct region id
 * and a fresh DOM. They insert plain DOM nodes rather than using renderHTML(),
 * keeping this suite independent of the Interactivity API insertion feature.
 */

import { describe, expect, it, vi } from 'vitest';
import { actions, state as routerState } from '../index';
import { watch } from '../../../interactivity/src/utils';
import { traverseTo } from './fixtures/helpers';
import { store } from '../../../interactivity/src/store';
import {
	hydrateRegions,
	initialVdomPromise,
} from '../../../interactivity/src/hydration';
import '../../../interactivity/src/directives';

// Fills the jsdom gaps before the router module evaluates.
await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

// Suppress `state.navigation` deprecation warnings that trip the global
// `not.toHaveWarned` console matcher.
/* eslint-disable @wordpress/wp-global-usage */
( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
/* eslint-enable @wordpress/wp-global-usage */

const page = ( body: string ) =>
	`<!DOCTYPE html><html><head><title>t</title></head><body>${ body }</body></html>`;

const tick = () => new Promise( ( r ) => setTimeout( r, 0 ) );

const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

const setup = async ( namespace: string, regionId: string ) => {
	document.body.innerHTML = `<section data-wp-interactive="${ namespace }"><div id="${ regionId }" data-wp-interactive="${ namespace }" data-wp-router-region="${ regionId }"><p>origin</p></div></section>`;
	store( namespace, {} );
	await hydrateRegions();
	await initialVdomPromise;
	await tick();
	await tick();
};

const insert = ( regionId: string ) => {
	const region = document.querySelector( `#${ regionId }` );
	const node = document.createElement( 'p' );
	node.textContent = 'inserted';
	region?.appendChild( node );
};

const destination = ( namespace: string, regionId: string ) =>
	page(
		`<section data-wp-interactive="${ namespace }"><div id="${ regionId }" data-wp-interactive="${ namespace }" data-wp-router-region="${ regionId }"><p>destination</p></div></section>`
	);

describe( 'router URL ordering', () => {
	it( 'keeps cached destination content when a URL watcher inserts during traversal', async () => {
		const namespace = 'test/traversal-insertion-order';
		const regionId = 'traversal-region';
		await setup( namespace, regionId );
		const href = 'http://localhost/traversal-insertion-order';
		await actions.prefetch( href, {
			html: destination( namespace, regionId ),
		} );
		let inserted = false;
		const stop = watch( () => {
			if ( routerState.url === href && ! inserted ) {
				inserted = true;
				insert( regionId );
			}
		} );
		try {
			traverseTo( href );
			await tick();
			await flush();
			expect(
				document.querySelector( `#${ regionId }` )
			).toHaveTextContent( 'destinationinserted' );
		} finally {
			stop();
		}
	} );
	it( 'keeps destination content when a URL watcher inserts during navigation', async () => {
		const namespace = 'test/navigation-insertion-order';
		const regionId = 'ordering-region';
		await setup( namespace, regionId );
		const href = 'http://localhost/navigation-insertion-order';
		let inserted = false;
		const stop = watch( () => {
			if ( routerState.url === href && ! inserted ) {
				inserted = true;
				insert( regionId );
			}
		} );
		try {
			await actions.navigate( href, {
				html: destination( namespace, regionId ),
			} );
			await tick();
			await flush();
			expect(
				document.querySelector( `#${ regionId }` )
			).toHaveTextContent( 'destinationinserted' );
		} finally {
			stop();
		}
	} );

	it( 'keeps cached destination content when a URL watcher inserts during traversal', async () => {
		const namespace = 'test/traversal-insertion-order';
		const regionId = 'traversal-region';
		await setup( namespace, regionId );
		const href = 'http://localhost/traversal-insertion-order';
		await actions.prefetch( href, {
			html: destination( namespace, regionId ),
		} );
		let inserted = false;
		const stop = watch( () => {
			if ( routerState.url === href && ! inserted ) {
				inserted = true;
				insert( regionId );
			}
		} );
		try {
			traverseTo( href );
			await tick();
			await flush();
			expect(
				document.querySelector( `#${ regionId }` )
			).toHaveTextContent( 'destinationinserted' );
		} finally {
			stop();
		}
	} );
} );
