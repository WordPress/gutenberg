/**
 * Outside-island hydration and island-root guards.
 *
 * - No island around the container + HTML carrying `data-wp-interactive` →
 *   the parsed nodes are placed per `mode` and the HTML's island is
 *   hydrated via the first-render path (the same path `hydrateRegions`
 *   uses); subsequent splices target the island normally. Without an
 *   island in the HTML, renderHTML warns and does nothing.
 * - Island-root `replace` requires exactly one island in the new content,
 *   so one renderer keeps driving one island root; otherwise warn + no-op.
 * - Island-root `before`/`after` warn + no-op. The full rule is in
 *   island-root-operations.jsdom.test.ts.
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
