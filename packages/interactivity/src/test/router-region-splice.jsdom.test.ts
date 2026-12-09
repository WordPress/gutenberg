/**
 * Router-region splice tests — the region signal must mirror the tree.
 *
 * The `router-region` directive renders `routerRegions.get( id ).value` as
 * the region's children. After a navigation the signal holds the region
 * vnode; a `renderHTML` splice rebuilds the TREE path — but the path
 * rebuild RE-CREATES the region's `Directives` wrapper, whose render re-runs
 * the `router-region` callback and re-reads the signal. Without a
 * write-through, the signal still holds the PRE-splice vnode, so preact
 * diffs it against the just-spliced tree and REMOVES the new content — the
 * splice is reverted DURING the splice's own render (a silent no-op).
 *
 * `spliceIntoTree` in render.ts writes the rebuilt region content into the
 * signal through `updateRegion` before the render, so the signal mirrors the
 * tree and every splice sticks.
 *
 * Signal states: `undefined` (SSR, directive keeps the tree's children),
 * a vnode (navigated, directive renders it), `null` (hidden — a navigation
 * removed the region; the directive renders nothing). Only navigated
 * regions are written through; SSR needs no mirror and hidden regions must
 * stay hidden.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement, h, type VNode } from 'preact';
import '../directives'; // Registers all the core directives.
import { store } from '../store';
import { asDangerousHTML } from '../html';
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';
import { routerRegions, updateRegion } from '../directives/router-region';
import { Directives } from '../hooks';
import { toVdom } from '../vdom';
import { navigationContextSignal } from '../scopes';
import { navigationSignal } from '../utils';

const NS = 'test/router-region-splice';

const { state } = store( NS, {
	state: { count: 0, active: true },
	actions: {
		inc() {
			state.count += 1;
		},
	},
} );

/* eslint-disable @wordpress/wp-global-usage */
const testGlobalThis = globalThis as typeof globalThis & {
	IS_GUTENBERG_PLUGIN?: boolean;
};
let originalIsGutenbergPlugin: boolean | undefined;

( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;

beforeEach( () => {
	document.body.innerHTML = '';
	state.count = 0;
	originalIsGutenbergPlugin = testGlobalThis.IS_GUTENBERG_PLUGIN;
	testGlobalThis.IS_GUTENBERG_PLUGIN = false;
} );

afterEach( () => {
	testGlobalThis.IS_GUTENBERG_PLUGIN = originalIsGutenbergPlugin;
} );
/* eslint-enable @wordpress/wp-global-usage */

// Drains preact's effect queue reliably: a macrotask plus two frames.
const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

/**
 * Navigation-equivalent region update: sets the region signal to a fresh
 * region vnode with new children — the same shape `renderPage` writes via
 * `cloneRouterRegionContent( page.regions[ id ] )`.
 *
 * @param id       The region id.
 * @param children The children the region renders after the navigation.
 */
const navigateRegion = ( id: string, children: VNode[] ) => {
	routerRegions.get( id )!.value = h(
		'div',
		{ 'data-testid': 'region' },
		children
	) as VNode;
};

const islandHtml = ( regionId: string ) => `
	<div data-wp-interactive="${ NS }">
		<div data-testid="region" data-wp-router-region="${ regionId }">
			<p data-testid="ssr">ssr</p>
		</div>
	</div>
`;

// A spliced button with REAL directives: proves the splice persists AND the
// spliced content is fully interactive (not just present in the DOM).
const interactiveButton = ( id: string ) =>
	`<button data-testid="${ id }" data-wp-on--click="actions.inc" data-wp-text="state.count">0</button>`;

describe( 'renderHTML into a router region (after a navigation)', () => {
	it( 'a splice into a navigated region persists and its directives work', async () => {
		document.body.innerHTML = islandHtml( 'test-r1' );
		await hydrateRegions();
		await flush();

		// Navigation-equivalent: the region signal now holds fresh content.
		navigateRegion( 'test-r1', [
			h( 'p', null, 'a' ),
			h( 'p', null, 'b' ),
		] );
		await flush();

		const regionEl = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;
		expect( regionEl.querySelectorAll( 'p' ).length ).toBe( 2 );

		// Splice an INTERACTIVE button into the region. Without the
		// write-through, the stale signal reverts it during the splice's own
		// render (silent no-op).
		renderHTML( regionEl, interactiveButton( 'x' ) );
		await flush();
		const x = regionEl.querySelector(
			'[data-testid="x"]'
		) as HTMLButtonElement;
		expect( x ).not.toBeNull();

		// The spliced button is fully interactive — clicking it must
		// increment state and re-render its own data-wp-text.
		x.click();
		await flush();
		expect( x ).toHaveTextContent( '1' );
	} );

	it( 'successive splices into a navigated region accumulate (the signal mirrors the cumulative tree)', async () => {
		document.body.innerHTML = islandHtml( 'test-r1b' );
		await hydrateRegions();
		await flush();

		navigateRegion( 'test-r1b', [
			h( 'p', null, 'a' ),
			h( 'p', null, 'b' ),
		] );
		await flush();

		const regionEl = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;

		// Splice 1 appends button x. The write-through stores the rebuilt
		// region content (with x) into the signal.
		renderHTML( regionEl, interactiveButton( 'x' ) );
		await flush();

		// Splice 2 appends button y. Its path rebuild re-creates the region
		// wrapper again, which re-reads the signal — which must already
		// contain x, so the second splice builds on the first (no lost
		// content, no duplicates).
		renderHTML( regionEl, interactiveButton( 'y' ) );
		await flush();

		const children = regionEl.children;
		expect( children.length ).toBe( 4 ); // p, p, x, y
		expect( children[ 2 ] ).toHaveAttribute( 'data-testid', 'x' );
		expect( children[ 3 ] ).toHaveAttribute( 'data-testid', 'y' );

		// Both spliced buttons are interactive.
		( children[ 2 ] as HTMLButtonElement ).click();
		( children[ 3 ] as HTMLButtonElement ).click();
		await flush();
		expect( state.count ).toBe( 2 );
	} );

	it( "a splice into an SSR-only region persists and its directives work (signal undefined, children are the tree's)", async () => {
		document.body.innerHTML = islandHtml( 'test-r1c' );
		await hydrateRegions();
		await flush();

		const regionEl = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;

		// NO navigation — the signal is still undefined (SSR content). The
		// directive keeps the tree's children, so the splice persists
		// without any write-through.
		renderHTML( regionEl, interactiveButton( 'x' ) );
		await flush();
		const x = regionEl.querySelector(
			'[data-testid="x"]'
		) as HTMLButtonElement;
		expect( x ).not.toBeNull();

		// The spliced button is interactive.
		x.click();
		await flush();
		expect( x ).toHaveTextContent( '1' );
	} );

	it( 'a splice into a navigated region with a lower-priority directive keeps the directive applied', async () => {
		document.body.innerHTML = islandHtml( 'test-r1d' );
		await hydrateRegions();
		await flush();

		// Simulate a navigation whose region element ALSO carries a class
		// directive: `cloneRouterRegionContent` keeps the priority levels
		// BELOW `router-region`, so the signal holds a `Directives` wrapper
		// with the remaining ['class'] level — the same shape the real router
		// produces. The write-through must preserve that level.
		routerRegions.get( 'test-r1d' )!.value = h( Directives, {
			directives: {
				'router-region': [
					{
						value: 'test-r1d',
						namespace: NS,
						suffix: null,
						uniqueId: null,
					},
				],
				class: [
					{
						value: 'state.active',
						namespace: NS,
						suffix: 'bn-active',
						uniqueId: null,
					},
				],
			},
			priorityLevels: [ [ 'class' ] ],
			element: h(
				'div',
				{
					'data-testid': 'region',
					'data-wp-class--bn-active': 'state.active',
				},
				[ h( 'p', null, 'a' ) ]
			) as VNode,
			originalProps: {},
		} ) as VNode;
		await flush();

		const regionEl = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;
		expect( regionEl ).toHaveClass( 'bn-active' );

		// Splice into the region — must persist AND keep the class directive.
		renderHTML( regionEl, interactiveButton( 'x' ) );
		await flush();
		const x = regionEl.querySelector(
			'[data-testid="x"]'
		) as HTMLButtonElement;
		expect( x ).not.toBeNull();
		expect( regionEl ).toHaveClass( 'bn-active' );

		// And the spliced button is interactive.
		x.click();
		await flush();
		expect( x ).toHaveTextContent( '1' );
	} );

	it( 'a splice into a hidden region (null signal) is a no-op and does not resurrect it', async () => {
		document.body.innerHTML = islandHtml( 'test-r1e' );
		await hydrateRegions();
		await flush();

		const regionEl = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;

		// A navigation that REMOVES the region nulls its signal — the
		// directive renders null, so the region ELEMENT is removed from the
		// DOM entirely (probed behavior), not just emptied.
		routerRegions.get( 'test-r1e' )!.value = null;
		await flush();
		expect( document.querySelector( '[data-testid="region"]' ) ).toBeNull();

		// Splice into the (now detached) region element: nothing may appear
		// and the signal stays null (the write-through skips null signals).
		renderHTML( regionEl, interactiveButton( 'x' ) );
		await flush();
		expect( document.querySelector( '[data-testid="x"]' ) ).toBeNull();
		expect( routerRegions.get( 'test-r1e' )!.value ).toBeNull();

		// A LATER navigation that re-adds the region re-creates its element
		// and re-enables splicing.
		navigateRegion( 'test-r1e', [ h( 'p', null, 'a' ) ] );
		await flush();
		const newRegion = document.querySelector(
			'[data-testid="region"]'
		) as HTMLElement;
		expect( newRegion ).not.toBeNull();
		renderHTML( newRegion, interactiveButton( 'y' ) );
		await flush();
		const y = newRegion.querySelector(
			'[data-testid="y"]'
		) as HTMLButtonElement;
		expect( y ).not.toBeNull();
		expect( y ).toHaveTextContent( '0' );
	} );
} );

describe( 'renderHTML into a navigated region with other directives', () => {
	// The region element carries data-wp-context besides the router-region
	// directive, so the router stores a Directives vnode in the signal (the
	// levels after router-region), not a plain element vnode.
	const regionHtml = ( text: string ) =>
		`<div data-testid="region" data-wp-router-region="test-r-ctx" data-wp-context='{ "a": 1 }'><p>${ text }</p></div>`;

	// Same shape as the router's `cloneRouterRegionContent( page.regions[ id ] )`,
	// and like the router's `renderPage`, it bumps `navigationSignal` first.
	const navigate = ( text = 'navigated' ) => {
		const template = document.createElement( 'template' );
		template.innerHTML = regionHtml( text );
		const vdom: any = toVdom( template.content.firstElementChild!, NS );
		const levels: string[][] = vdom.props.priorityLevels;
		const index = levels.findIndex( ( level ) =>
			level.includes( 'router-region' )
		);
		navigationSignal.value += 1;
		routerRegions.get( 'test-r-ctx' )!.value = createElement( vdom.type, {
			...vdom.props,
			priorityLevels: levels.slice( index + 1 ),
		} ) as VNode;
	};

	it( 'does not invalidate the server context like a navigation does', async () => {
		document.body.innerHTML = `<div data-wp-interactive="${ NS }">${ regionHtml(
			'ssr'
		) }</div>`;
		await hydrateRegions();
		await flush();

		const beforeNavigation = navigationContextSignal.peek();
		navigate();
		await flush();
		// A navigation invalidates the server context.
		expect( navigationContextSignal.peek() ).toBeGreaterThan(
			beforeNavigation
		);

		const beforeSplice = navigationContextSignal.peek();
		renderHTML( '[data-testid="region"]', '<p>spliced</p>' );
		await flush();

		expect(
			document.querySelector( '[data-testid="region"]' )?.textContent
		).toBe( 'navigatedspliced' );
		expect( navigationContextSignal.peek() ).toBe( beforeSplice );
	} );

	it( 'still invalidates the server context on the next navigation after a splice', async () => {
		document.body.innerHTML = `<div data-wp-interactive="${ NS }">${ regionHtml(
			'ssr'
		) }</div>`;
		await hydrateRegions();
		await flush();
		navigate();
		await flush();
		renderHTML( '[data-testid="region"]', '<p>spliced</p>' );
		await flush();

		const beforeNavigation = navigationContextSignal.peek();
		navigate( 'second' );
		await flush();

		expect(
			document.querySelector( '[data-testid="region"]' )?.textContent
		).toBe( 'second' );
		expect( navigationContextSignal.peek() ).toBeGreaterThan(
			beforeNavigation
		);
	} );

	it( 'rejects replacing a region ancestor without invalidating the server context', async () => {
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><main data-testid="region-host">${ regionHtml(
			'ssr'
		) }</main></div>`;
		await hydrateRegions();
		await flush();
		navigate();
		await flush();
		renderHTML( '[data-testid="region"]', '<p>spliced</p>' );
		await flush();

		const beforeReplacement = navigationContextSignal.peek();
		expect(
			renderHTML( '[data-testid="region-host"]', regionHtml( 'local' ), {
				mode: 'inner',
			} )
		).toBe( false );
		await flush();

		expect(
			document.querySelector( '[data-testid="region"]' )?.textContent
		).toBe( 'navigatedspliced' );
		expect( navigationContextSignal.peek() ).toBe( beforeReplacement );
	} );
} );

describe( 'updateRegion', () => {
	it( 'leaves a region that still shows its server-rendered content alone', async () => {
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><div data-testid="region" data-wp-router-region="test-r-update"><p>ssr</p></div></div>`;
		await hydrateRegions();
		await flush();

		expect( updateRegion( 'test-r-update', h( 'p', null, 'x' ) ) ).toBe(
			false
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="region"]' )?.textContent
		).toBe( 'ssr' );
	} );

	it( 'leaves an unknown region alone', () => {
		expect( updateRegion( 'test-r-missing', h( 'p', null, 'x' ) ) ).toBe(
			false
		);
	} );

	it( 'leaves a hidden region alone', async () => {
		const regionId = 'test-r-update-hidden';
		document.body.innerHTML = islandHtml( regionId );
		await hydrateRegions();
		await flush();
		const region = routerRegions.get( regionId )!;
		region.value = null;
		await flush();

		expect( updateRegion( regionId, h( 'p', null, 'x' ) ) ).toBe( false );
		await flush();
		expect( region.peek() ).toBeNull();
		expect( document.querySelector( '[data-testid="region"]' ) ).toBeNull();
	} );
} );

describe( 'local edits that would remove a router region', () => {
	it( 'rejects inner on the parent of a hidden region and renders it again on the next navigation', async () => {
		const regionId = 'test-r-hidden-removal';
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><main data-testid="host"><div data-testid="region" data-wp-router-region="${ regionId }"><p>ssr</p></div></main></div>`;
		await hydrateRegions();
		await flush();

		// A navigation that no longer includes the region nulls its signal,
		// so the directive renders nothing and its element leaves the DOM.
		routerRegions.get( regionId )!.value = null;
		await flush();
		const host = document.querySelector(
			'[data-testid="host"]'
		) as HTMLElement;
		expect( host.querySelector( '[data-testid="region"]' ) ).toBeNull();

		// The region's directive is still mounted in the island tree, so a
		// local edit that would unmount it must be rejected even though the
		// live DOM no longer contains its element.
		expect(
			renderHTML( host, '<p data-testid="local">local</p>', {
				mode: 'inner',
			} )
		).toBe( false );
		expect( host ).not.toHaveTextContent( 'local' );

		// The region is still registered, so navigating back renders it.
		navigateRegion( regionId, [ h( 'p', null, 'back' ) ] );
		await flush();
		expect(
			document.querySelector( '[data-testid="region"]' )
		).toHaveTextContent( 'back' );
	} );

	it( 'allows replacing an ancestor whose only region marker is inert data-wp-html content', async () => {
		const regionId = 'test-r-inert';
		store( NS, {
			state: {
				html: asDangerousHTML(
					`<div data-wp-router-region="${ regionId }"><p>inert</p></div>`
				),
			},
		} );
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }">
				<section data-testid="ancestor">
					<div data-wp-html="state.html">
						<div data-wp-router-region="${ regionId }"><p>inert</p></div>
					</div>
				</section>
			</div>
		`;
		await hydrateRegions();
		await flush();

		const ancestor = document.querySelector(
			'[data-testid="ancestor"]'
		) as HTMLElement;
		expect(
			renderHTML( ancestor, '<p data-testid="new">new</p>', {
				mode: 'inner',
			} )
		).toBe( true );
		expect(
			document.querySelector( '[data-testid="new"]' )
		).not.toBeNull();
	} );

	it( 'rejects markup for a router region the router already manages', async () => {
		const regionId = 'test-r-already-managed';
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><main data-testid="host"><div data-testid="region" data-wp-router-region="${ regionId }"><p>ssr</p></div><div data-testid="sink"></div></main></div>`;
		await hydrateRegions();
		await flush();

		navigateRegion( regionId, [ h( 'p', null, 'navigated' ) ] );
		await flush();
		const sink = document.querySelector(
			'[data-testid="sink"]'
		) as HTMLElement;
		const markup = `<div data-testid="inserted" data-wp-router-region="${ regionId }"><p>inserted</p></div>`;

		expect( renderHTML( sink, markup ) ).toBe( false );
		expect( sink ).toBeEmptyDOMElement();
	} );

	it( 'inserts markup for a router region the router has not seen', async () => {
		const regionId = 'test-r-new-region';
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><main data-testid="host"><div data-testid="sink"></div></main></div>`;
		await hydrateRegions();
		await flush();

		const sink = document.querySelector(
			'[data-testid="sink"]'
		) as HTMLElement;
		const markup = `<div data-testid="inserted" data-wp-router-region="${ regionId }"><p>inserted</p></div>`;

		expect( renderHTML( sink, markup, { mode: 'inner' } ) ).toBe( true );
		expect(
			sink.querySelector( '[data-testid="inserted"]' )
		).toHaveTextContent( 'inserted' );
	} );
} );
