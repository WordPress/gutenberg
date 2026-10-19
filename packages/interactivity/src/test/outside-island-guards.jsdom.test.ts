/**
 * Outside-island hydration and island-root guards.
 *
 * - No island around the container + HTML carrying `data-wp-interactive` →
 *   the parsed nodes are placed per `mode` and the HTML's island is
 *   hydrated via the first-render path (the same path `hydrateRegions`
 *   uses); subsequent splices target the island normally. Without an
 *   island in the HTML, renderHTML warns and does nothing.
 * - Island-root `replace` requires the new content to carry an island, so
 *   the fragment's tree is never orphaned; otherwise warn + no-op.
 * - Island-root `before`/`after` warn + no-op.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../store';
import { getContext } from '../scopes';
import '../directives'; // Registers all the core directives.
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';
import { asDangerousHTML } from '../html';

const NS = 'test/outside-island';

const { state } = store( NS, {
	state: { text: 'initial', inits: 0 },
	actions: {
		setChanged() {
			state.text = 'changed';
		},
		countInit() {
			state.inits += 1;
		},
	},
} );

// Drains preact's effect queue reliably: a macrotask plus two frames.
const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

/* eslint-disable @wordpress/wp-global-usage */
const testGlobalThis = globalThis as typeof globalThis & {
	IS_GUTENBERG_PLUGIN?: boolean;
};
let originalIsGutenbergPlugin: boolean | undefined;

( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;

beforeEach( () => {
	document.body.innerHTML = '';
	state.text = 'initial';
	originalIsGutenbergPlugin = testGlobalThis.IS_GUTENBERG_PLUGIN;
	testGlobalThis.IS_GUTENBERG_PLUGIN = false;
} );

afterEach( () => {
	testGlobalThis.IS_GUTENBERG_PLUGIN = originalIsGutenbergPlugin;
} );
/* eslint-enable @wordpress/wp-global-usage */

describe( 'renderHTML outside any island', () => {
	it( 'hydrates an HTML island into a container that has no island around it', async () => {
		document.body.innerHTML = '<div data-testid="host"></div>';
		const host = document.querySelector( '[data-testid="host"]' )!;

		// The container has no island around it, but the HTML itself IS an
		// island (root carries data-wp-interactive). It must be hydrated
		// into the container via the sanctioned first-render path.
		renderHTML(
			host,
			`<div data-wp-interactive="${ NS }">
				<div data-testid="feed"></div>
				<span data-testid="txt" data-wp-text="state.text">initial</span>
			</div>`
		);
		await flush();

		// The island exists and its directives work.
		const txt = document.querySelector( '[data-testid="txt"]' );
		expect( txt ).not.toBeNull();
		expect( txt?.textContent ).toBe( 'initial' );

		// A subsequent splice into a container INSIDE the island must work
		// (the island is now a normal hydrated island).
		renderHTML(
			'[data-testid="feed"]',
			'<button data-testid="btn" data-wp-on--click="actions.setChanged">go</button>'
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="btn"]' )
		).not.toBeNull();

		// The spliced button is interactive.
		(
			document.querySelector( '[data-testid="btn"]' ) as HTMLButtonElement
		 ).click();
		await flush();
		expect( txt?.textContent ).toBe( 'changed' );
	} );

	it( 'warns and does nothing when there is no island and the HTML has no island', async () => {
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		document.body.innerHTML = '<div data-testid="host"></div>';
		renderHTML( '[data-testid="host"]', '<p data-testid="p">plain</p>' );
		expect( console ).toHaveWarned();
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
		expect( document.querySelector( '[data-testid="p"]' ) ).toBeNull();
	} );

	it( 'hydrates every island in the HTML, not only the first', async () => {
		document.body.innerHTML = '<div data-testid="host"></div>';
		renderHTML(
			'[data-testid="host"]',
			`<div data-wp-interactive="${ NS }">
				<button data-testid="a" data-wp-on--click="actions.setChanged">a</button>
			</div>
			<div data-wp-interactive="${ NS }">
				<span data-testid="b" data-wp-text="state.text">initial</span>
			</div>`
		);
		await flush();

		// Clicking in the first island updates the text in the second one,
		// which only happens if both were hydrated.
		(
			document.querySelector( '[data-testid="a"]' ) as HTMLButtonElement
		 ).click();
		await flush();
		expect(
			document.querySelector( '[data-testid="b"]' )?.textContent
		).toBe( 'changed' );
	} );

	it( 'hydrates islands nested inside plain wrappers in the HTML', async () => {
		document.body.innerHTML = '<div data-testid="host"></div>';
		renderHTML(
			'[data-testid="host"]',
			`<div class="card">
				<div data-wp-interactive="${ NS }">
					<button data-testid="a" data-wp-on--click="actions.setChanged">a</button>
					<span data-testid="b" data-wp-text="state.text">initial</span>
				</div>
			</div>`
		);
		await flush();

		(
			document.querySelector( '[data-testid="a"]' ) as HTMLButtonElement
		 ).click();
		await flush();
		expect(
			document.querySelector( '[data-testid="b"]' )?.textContent
		).toBe( 'changed' );
	} );

	it( 'hydrates an island from the HTML once when hydrateRegions runs afterwards', async () => {
		// e.g. a module that calls renderHTML before the page's hydration
		// reaches the islands, or before hydration starts at all.
		state.inits = 0;
		document.body.innerHTML = '<div data-testid="host"></div>';
		renderHTML(
			'[data-testid="host"]',
			`<div data-wp-interactive="${ NS }">
				<span data-wp-init="actions.countInit"></span>
			</div>`
		);
		await hydrateRegions();
		await flush();

		expect( state.inits ).toBe( 1 );
	} );
} );

describe( 'HTML-island fallback honors mode', () => {
	const islandHtml = `
		<div data-wp-interactive="${ NS }" data-testid="island">
			<span data-testid="txt" data-wp-text="state.text">initial</span>
		</div>
	`;

	const setupHost = ( content = '' ) => {
		document.body.innerHTML = `<div data-testid="host">${ content }</div>`;
		return document.querySelector( '[data-testid="host"]' )!;
	};

	it( "prepend: the island lands BEFORE the host's existing children, hydrated", async () => {
		const host = setupHost( '<p data-testid="existing">old</p>' );
		renderHTML( host, islandHtml, { mode: 'prepend' } );
		await flush();

		expect( host.children.length ).toBe( 2 );
		expect( host.children[ 0 ] ).toHaveAttribute( 'data-testid', 'island' );
		expect( host.children[ 1 ] ).toHaveAttribute(
			'data-testid',
			'existing'
		);
		// Hydrated: the directive works.
		expect( host.querySelector( '[data-testid="txt"]' )?.textContent ).toBe(
			'initial'
		);
	} );

	it( "inner: the island REPLACES the host's children, hydrated", async () => {
		const host = setupHost( '<p data-testid="existing">old</p>' );
		renderHTML( host, islandHtml, { mode: 'inner' } );
		await flush();

		expect( host.querySelector( '[data-testid="existing"]' ) ).toBeNull();
		expect( host.children.length ).toBe( 1 );
		expect( host.children[ 0 ] ).toHaveAttribute( 'data-testid', 'island' );
		expect( host.querySelector( '[data-testid="txt"]' )?.textContent ).toBe(
			'initial'
		);
	} );

	it( 'before: the island becomes a sibling immediately BEFORE the host, hydrated', async () => {
		const host = setupHost();
		renderHTML( host, islandHtml, { mode: 'before' } );
		await flush();

		expect( host.previousElementSibling ).toHaveAttribute(
			'data-testid',
			'island'
		);
		expect(
			document.querySelector( '[data-testid="txt"]' )?.textContent
		).toBe( 'initial' );
	} );

	it( 'after: the island becomes a sibling immediately AFTER the host, hydrated', async () => {
		const host = setupHost();
		renderHTML( host, islandHtml, { mode: 'after' } );
		await flush();

		expect( host.nextElementSibling ).toHaveAttribute(
			'data-testid',
			'island'
		);
		expect(
			document.querySelector( '[data-testid="txt"]' )?.textContent
		).toBe( 'initial' );
	} );

	it( 'replace: the host is replaced by the island, hydrated, and accepts follow-up splices', async () => {
		const host = setupHost();
		renderHTML( host, islandHtml, { mode: 'replace' } );
		await flush();

		expect( document.querySelector( '[data-testid="host"]' ) ).toBeNull();
		const island = document.querySelector( '[data-testid="island"]' );
		expect( island ).not.toBeNull();
		expect(
			document.querySelector( '[data-testid="txt"]' )?.textContent
		).toBe( 'initial' );

		// A subsequent splice into the new island works (not orphaned).
		renderHTML(
			'[data-testid="island"]',
			'<button data-testid="btn" data-wp-on--click="actions.setChanged">go</button>'
		);
		await flush();
		(
			document.querySelector( '[data-testid="btn"]' ) as HTMLButtonElement
		 ).click();
		await flush();
		expect(
			document.querySelector( '[data-testid="txt"]' )?.textContent
		).toBe( 'changed' );
	} );
} );

describe( 'renderHTML at the island root', () => {
	it( 'replacing the island root with non-island HTML warns and does nothing', async () => {
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-testid="island">
				<span data-testid="inner" data-wp-text="state.text">initial</span>
			</div>
		`;
		await flush();
		const islandEl = document.querySelector(
			'[data-testid="island"]'
		) as HTMLElement;

		// Replacing the island root with a NON-island element would orphan
		// the fragment (no island to find on subsequent calls) — must warn
		// and leave the tree untouched.
		renderHTML( islandEl, '<p data-testid="p">plain</p>', {
			mode: 'replace',
		} );
		await flush();

		expect( console ).toHaveWarned();
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;

		// The tree is untouched and still functional.
		expect(
			document.querySelector( '[data-testid="island"]' )
		).not.toBeNull();
		expect( document.querySelector( '[data-testid="p"]' ) ).toBeNull();
	} );

	it( 'replacing the island root with island HTML works and stays interactive', async () => {
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-testid="island">
				<span data-testid="old" data-wp-text="state.text">initial</span>
			</div>
		`;
		await flush();
		const islandEl = document.querySelector(
			'[data-testid="island"]'
		) as HTMLElement;

		renderHTML(
			islandEl,
			`<section data-wp-interactive="${ NS }" data-testid="island2">
				<span data-testid="txt" data-wp-text="state.text">initial</span>
			</section>`,
			{ mode: 'replace' }
		);
		await flush();

		// The old island is gone; the new island is in place.
		expect( document.querySelector( '[data-testid="island"]' ) ).toBeNull();
		const txt = document.querySelector( '[data-testid="txt"]' );
		expect( txt ).not.toBeNull();
		expect( txt?.textContent ).toBe( 'initial' );

		// A subsequent splice inside the NEW island works (not orphaned).
		renderHTML(
			'[data-testid="island2"]',
			'<button data-testid="btn" data-wp-on--click="actions.setChanged">go</button>'
		);
		await flush();
		(
			document.querySelector( '[data-testid="btn"]' ) as HTMLButtonElement
		 ).click();
		await flush();
		expect( txt?.textContent ).toBe( 'changed' );
	} );

	it( 'replacing the island root with an island that has other directives works', async () => {
		// The new root carries data-wp-context, so its vnode is a Directives
		// wrapper with the attributes in `originalProps`.
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-testid="island">
				<span data-wp-text="state.text">initial</span>
			</div>
		`;
		await flush();

		renderHTML(
			'[data-testid="island"]',
			`<section data-wp-interactive="${ NS }" data-wp-context='{ "label": "ctx" }' data-testid="island2">
				<span data-testid="txt" data-wp-text="context.label">initial</span>
			</section>`,
			{ mode: 'replace' }
		);
		await flush();

		expect( document.querySelector( '[data-testid="island"]' ) ).toBeNull();
		expect(
			document.querySelector( '[data-testid="txt"]' )?.textContent
		).toBe( 'ctx' );
	} );

	it( 'warns and does nothing when inserting before/after the island root', async () => {
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-testid="island">
				<span data-testid="inner">x</span>
			</div>
		`;
		await flush();
		const islandEl = document.querySelector(
			'[data-testid="island"]'
		) as HTMLElement;

		// `before` and `after` share the same island-root guard branch. The
		// module-level warn dedupe (`logged` in utils.ts) silences a second
		// IDENTICAL message, so the warn is asserted once and the DOM
		// outcome (nothing inserted) for both modes. Element-sibling checks:
		// the multiline template leaves whitespace TEXT nodes around the
		// island, which are not insertions.
		renderHTML( islandEl, '<p>plain</p>', { mode: 'before' } );
		await flush();
		expect( console ).toHaveWarned();
		expect( islandEl.previousElementSibling ).toBeNull();

		renderHTML( islandEl, '<p>plain</p>', { mode: 'after' } );
		await flush();
		expect( islandEl.nextElementSibling ).toBeNull();

		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
	} );
} );

describe( 'renderHTML return value', () => {
	it( 'returns true when the content is rendered', async () => {
		document.body.innerHTML = `<div data-wp-interactive="${ NS }"><div data-testid="feed"></div></div>`;
		expect( renderHTML( '[data-testid="feed"]', '<p>a</p>' ) ).toBe( true );
		expect(
			renderHTML( '[data-testid="feed"]', '<p>b</p>', { mode: 'inner' } )
		).toBe( true );
	} );

	it( 'returns true when an island in the HTML is hydrated outside any island', async () => {
		document.body.innerHTML = '<div data-testid="host"></div>';
		expect(
			renderHTML(
				'[data-testid="host"]',
				`<div data-wp-interactive="${ NS }"></div>`
			)
		).toBe( true );
	} );

	it( 'returns false when a guard rejects the call, even without SCRIPT_DEBUG', async () => {
		document.body.innerHTML = `
			<div data-testid="host"></div>
			<div data-wp-interactive="${ NS }" data-testid="island"></div>
		`;
		// No island around the container and none in the HTML.
		expect( renderHTML( '[data-testid="host"]', '<p>plain</p>' ) ).toBe(
			false
		);
		// Unsupported mode for the island root.
		expect(
			renderHTML( '[data-testid="island"]', '<p>x</p>', {
				mode: 'before',
			} )
		).toBe( false );
	} );
} );

describe( 'renderHTML and data-wp-html', () => {
	const HTML_NS = 'test/outside-island-html';
	const { state: htmlState } = store( HTML_NS, {
		state: {
			get html() {
				return asDangerousHTML( '<ul data-testid="inside"></ul>' );
			},
		},
	} );

	const setupHtmlIsland = async () => {
		document.body.innerHTML = `
			<div data-wp-interactive="${ HTML_NS }">
				<div data-testid="owner" data-wp-html="state.html"></div>
			</div>
		`;
		await hydrateRegions();
		await flush();
		expect( htmlState.html ).toBeDefined();
		expect(
			document.querySelector( '[data-testid="inside"]' )
		).not.toBeNull();
	};

	it.each( [ 'append', 'prepend', 'inner' ] as const )(
		'rejects %s into the data-wp-html element, whose content the directive owns',
		async ( mode ) => {
			await setupHtmlIsland();
			const owner = document.querySelector( '[data-testid="owner"]' )!;
			const before = owner.innerHTML;

			expect( renderHTML( owner, '<p>x</p>', { mode } ) ).toBe( false );
			await flush();
			expect( owner.innerHTML ).toBe( before );
		}
	);

	it( 'names data-wp-html in the warning for a container inside its content', async () => {
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		await setupHtmlIsland();

		expect( renderHTML( '[data-testid="inside"]', '<li>x</li>' ) ).toBe(
			false
		);
		expect( console ).toHaveWarnedWith(
			expect.stringContaining( 'data-wp-html' )
		);
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
	} );
} );

describe( 'renderHTML lifecycle and directive ownership', () => {
	const windowListeners = vi.spyOn( window, 'addEventListener' );

	afterEach( () => {
		for ( const [ event, listener, options ] of windowListeners.mock
			.calls ) {
			if ( event.startsWith( 'renderhtml-review-' ) ) {
				window.removeEventListener( event, listener, options );
			}
		}
		windowListeners.mockClear();
	} );

	it( 'keeps each replacement island reachable without hydrating it again', async () => {
		const namespace = 'test/multiple-replacement-roots';
		let inits = 0;
		store( namespace, {
			callbacks: {
				init() {
					inits += 1;
				},
			},
		} );
		document.body.innerHTML = `<div id="multiple-original" data-wp-interactive="${ namespace }"></div>`;
		await hydrateRegions();
		await flush();
		renderHTML(
			'#multiple-original',
			`<section id="replacement-first" data-wp-interactive="${ namespace }" data-wp-init="callbacks.init"></section><section id="replacement-second" data-wp-interactive="${ namespace }" data-wp-init="callbacks.init"></section>`,
			{ mode: 'replace' }
		);
		await flush();
		await hydrateRegions();
		await flush();
		expect( inits ).toBe( 2 );

		expect( renderHTML( '#replacement-second', '<p>second</p>' ) ).toBe(
			true
		);
		await flush();
		expect( renderHTML( '#replacement-first', '<p>first</p>' ) ).toBe(
			true
		);
		await flush();
		expect(
			document.querySelector( '#replacement-first' )
		).toHaveTextContent( 'first' );
		expect(
			document.querySelector( '#replacement-second' )
		).toHaveTextContent( 'second' );
		expect( inits ).toBe( 2 );
	} );

	it( 'preserves neighboring islands when replacing one shared replacement root', async () => {
		const namespace = 'test/shared-root-replacement';
		let inits = 0;
		store( namespace, {
			callbacks: {
				init() {
					inits += 1;
				},
			},
		} );
		document.body.innerHTML = `<div id="shared-original" data-wp-interactive="${ namespace }"></div>`;
		await hydrateRegions();
		renderHTML(
			'#shared-original',
			`<section id="shared-first" data-wp-interactive="${ namespace }"></section><section id="shared-second" data-wp-interactive="${ namespace }" data-wp-init="callbacks.init"></section>`,
			{ mode: 'replace' }
		);
		await flush();
		const neighbor = document.querySelector( '#shared-second' );
		renderHTML(
			'#shared-first',
			`<section id="shared-third" data-wp-interactive="${ namespace }"></section>`,
			{ mode: 'replace' }
		);
		await flush();
		expect( document.querySelector( '#shared-second' ) ).toBe( neighbor );
		expect( inits ).toBe( 1 );
		expect( renderHTML( '#shared-third', '<p>third</p>' ) ).toBe( true );
		await flush();
		expect( document.querySelector( '#shared-third' ) ).toHaveTextContent(
			'third'
		);
	} );

	it( 'hydrates islands inside plain replacement wrappers only once', async () => {
		const namespace = 'test/wrapped-replacement';
		let inits = 0;
		store( namespace, {
			callbacks: {
				init() {
					inits += 1;
				},
			},
		} );
		document.body.innerHTML = `<div id="wrapped-original" data-wp-interactive="${ namespace }"></div>`;
		await hydrateRegions();
		renderHTML(
			'#wrapped-original',
			`<section data-wp-interactive="${ namespace }"></section><div><section id="wrapped-island" data-wp-interactive="${ namespace }" data-wp-init="callbacks.init"></section></div>`,
			{ mode: 'replace' }
		);
		await flush();
		await hydrateRegions();
		await flush();
		expect( inits ).toBe( 1 );
		expect( renderHTML( '#wrapped-island', '<p>inserted</p>' ) ).toBe(
			true
		);
		await flush();
		expect( inits ).toBe( 1 );
	} );

	it( 'skips roots replaced while document hydration is pending', async () => {
		document.body.innerHTML = `<div id="pending-original" data-wp-interactive="${ NS }"></div>`;
		const pending = hydrateRegions();
		renderHTML(
			'#pending-original',
			`<section id="pending-replacement" data-wp-interactive="${ NS }"></section>`,
			{ mode: 'replace' }
		);
		await expect( pending ).resolves.toBeUndefined();
		expect(
			document.querySelector( '#pending-replacement' )
		).not.toBeNull();
	} );

	it.each( [
		[ 'first', 'detach' ],
		[ 'second', 'detach' ],
		[ 'first', 'remove attribute' ],
		[ 'second', 'remove attribute' ],
		[ 'first', 'add ancestor' ],
		[ 'second', 'add ancestor' ],
	] )(
		'rechecks eligibility after the %s yield: %s',
		async ( yieldPoint, mutation ) => {
			document.body.innerHTML = `<section data-wp-interactive="${ NS }"><span data-wp-text="state.text">server</span></section>`;
			const island = document.querySelector( 'section' )!;
			const text = island.querySelector( 'span' )!;
			const pending = hydrateRegions();
			if ( yieldPoint === 'second' ) {
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
			}
			const wrapper = document.createElement( 'main' );
			if ( mutation === 'detach' ) {
				island.remove();
			} else if ( mutation === 'remove attribute' ) {
				island.removeAttribute( 'data-wp-interactive' );
			} else {
				wrapper.setAttribute( 'data-wp-interactive', NS );
				island.before( wrapper );
				wrapper.append( island );
			}
			await pending;
			await flush();
			expect( text ).toHaveTextContent( 'server' );

			island.setAttribute( 'data-wp-interactive', NS );
			document.body.append( island );
			wrapper.remove();
			await hydrateRegions();
			await flush();
			expect( text ).toHaveTextContent( 'initial' );
		}
	);

	it( 'preserves shared islands outside a cleared plain wrapper', async () => {
		const namespace = 'test/shared-wrapper-disposal';
		store( namespace, {} );
		document.body.innerHTML = `<section id="wrapper-original" data-wp-interactive="${ namespace }"></section>`;
		await hydrateRegions();
		renderHTML(
			'#wrapper-original',
			`<section id="wrapper-neighbor" data-wp-interactive="${ namespace }"></section><div id="plain-wrapper"><section data-wp-interactive="${ namespace }"></section></div>`,
			{ mode: 'replace' }
		);
		await flush();
		const neighbor = document.querySelector( '#wrapper-neighbor' );
		renderHTML(
			'#plain-wrapper',
			`<section id="wrapper-new" data-wp-interactive="${ namespace }"></section>`,
			{ mode: 'inner' }
		);
		await flush();
		expect( document.querySelector( '#wrapper-neighbor' ) ).toBe(
			neighbor
		);
		expect( document.querySelector( '#wrapper-new' ) ).not.toBeNull();
	} );

	it( 'hydrates islands inserted beside shared replacement roots only once', async () => {
		const namespace = 'test/shared-sibling-insertion';
		let inits = 0;
		store( namespace, {
			callbacks: {
				init() {
					inits += 1;
				},
			},
		} );
		document.body.innerHTML = `<section id="sibling-original" data-wp-interactive="${ namespace }"></section>`;
		await hydrateRegions();
		renderHTML(
			'#sibling-original',
			`<section id="sibling-first" data-wp-interactive="${ namespace }"></section><section data-wp-interactive="${ namespace }"></section>`,
			{ mode: 'replace' }
		);
		renderHTML(
			'#sibling-first',
			`<div><section data-wp-interactive="${ namespace }" data-wp-init="callbacks.init"></section></div>`,
			{ mode: 'before' }
		);
		await flush();
		await hydrateRegions();
		await flush();
		expect( inits ).toBe( 1 );
	} );

	it( 'preserves replacement-root context and mounts its listeners only once across subsequent insertions', async () => {
		const namespace = 'test/replacement-root-ownership';
		let inits = 0;
		let events = 0;
		store( namespace, {
			actions: {
				increment() {
					getContext< { count: number } >().count += 1;
				},
			},
			callbacks: {
				init() {
					inits += 1;
				},
				onEvent() {
					events += 1;
				},
			},
		} );
		document.body.innerHTML = `<div id="original-root" data-wp-interactive="${ namespace }"></div>`;
		await hydrateRegions();
		await flush();

		renderHTML(
			'#original-root',
			`<section id="replacement-root" data-wp-interactive="${ namespace }" data-wp-context='{ "count": 0 }' data-wp-init="callbacks.init" data-wp-on-window--renderhtml-review-root="callbacks.onEvent">
				<button data-wp-on--click="actions.increment" data-wp-text="context.count"></button>
				<div id="replacement-slot"></div>
			</section>`,
			{ mode: 'replace' }
		);
		await flush();
		expect( inits ).toBe( 1 );
		const button = document.querySelector< HTMLButtonElement >(
			'#replacement-root button'
		);
		expect( button ).not.toBeNull();
		button!.click();
		await flush();
		expect( button ).toHaveTextContent( '1' );

		renderHTML( '#replacement-slot', '<p>inserted</p>' );
		await flush();
		window.dispatchEvent( new Event( 'renderhtml-review-root' ) );

		expect( {
			inits,
			events,
			count: document.querySelector( '#replacement-root button' )
				?.textContent,
		} ).toEqual( { inits: 1, events: 1, count: '1' } );
	} );

	it( "disposes listeners in islands removed when replacing a plain host's children", async () => {
		const namespace = 'test/fallback-island-disposal';
		let events = 0;
		store( namespace, {
			callbacks: {
				onEvent() {
					events += 1;
				},
			},
		} );
		document.body.innerHTML = `<main id="fallback-host"><div id="removed-island" data-wp-interactive="${ namespace }" data-wp-on-window--renderhtml-review-disposal="callbacks.onEvent"></div></main>`;
		await hydrateRegions();
		await flush();
		window.dispatchEvent( new Event( 'renderhtml-review-disposal' ) );
		expect( events ).toBe( 1 );

		renderHTML(
			'#fallback-host',
			`<div data-wp-interactive="${ namespace }">replacement</div>`,
			{ mode: 'inner' }
		);
		await flush();
		expect( document.querySelector( '#removed-island' ) ).toBeNull();
		window.dispatchEvent( new Event( 'renderhtml-review-disposal' ) );
		expect( events ).toBe( 1 );
	} );

	it.each( [ 'before', 'after', 'replace' ] as const )(
		'inherits the parent namespace for %s at a nested island root',
		async ( mode ) => {
			const parentNamespace = `test/insertion-parent-${ mode }`;
			const childNamespace = `test/insertion-child-${ mode }`;
			store( parentNamespace, { state: { label: 'PARENT' } } );
			store( childNamespace, { state: { label: 'CHILD' } } );
			document.body.innerHTML = `<div data-wp-interactive="${ parentNamespace }"><section id="nested-island" data-wp-interactive="${ childNamespace }"></section></div>`;
			await hydrateRegions();
			await flush();

			renderHTML(
				'#nested-island',
				'<p id="inserted-sibling" data-wp-text="state.label"></p>',
				{ mode }
			);
			await flush();
			expect(
				document.querySelector( '#inserted-sibling' )
			).toHaveTextContent( 'PARENT' );
		}
	);

	it( 'rejects a template target without changing its content', async () => {
		const namespace = 'test/template-insertion-guard';
		store( namespace, { state: {} } );
		document.body.innerHTML = `<div data-wp-interactive="${ namespace }"><template id="template-target"><b>old</b></template></div>`;
		await hydrateRegions();
		await flush();

		expect
			.soft( renderHTML( '#template-target', '<i>new</i>' ) )
			.toBe( false );
		await flush();
		expect( document.querySelector( '#template-target' )?.innerHTML ).toBe(
			'<b>old</b>'
		);
	} );

	it( 'allows insertion when a suffixed directive makes the parser discard data-wp-html', async () => {
		const namespace = 'test/html-owner-parser-conflict';
		store( namespace, { state: { html: null } } );
		document.body.innerHTML = `<div data-wp-interactive="${ namespace }"><div id="discarded-html-owner" data-wp-html="state.html" data-wp-text--unsupported="state.html"><p>old</p></div></div>`;
		await hydrateRegions();
		await flush();

		expect
			.soft( renderHTML( '#discarded-html-owner', '<b>new</b>' ) )
			.toBe( true );
		await flush();
		expect(
			document.querySelector( '#discarded-html-owner' )?.textContent
		).toBe( 'oldnew' );
	} );
} );
