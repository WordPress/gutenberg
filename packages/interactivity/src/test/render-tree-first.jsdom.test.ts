/**
 * renderHTML outcome tests.
 *
 * These assert BEHAVIOR ONLY — the "what must be true" spec that any correct
 * implementation must satisfy.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { store } from '../store';
import { getContext } from '../scopes';
import '../directives'; // Registers all the core directives.
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';

const NS = 'test/tree-first';

const { state } = store( NS, {
	state: {
		text: 'initial',
		count: 0,
		items: [ 'x', 'y' ],
		initCounts: {} as Record< string, number >,
	},
	actions: {
		inc() {
			state.count += 1;
		},
		set7() {
			state.count = 7;
		},
		bump() {
			getContext< { n: number } >().n += 1;
		},
		watchText() {
			state.count = state.text.length;
		},
		// Counts how many times each item's data-wp-init ran, keyed by the
		// item's context id. Init must run exactly once per mounted item.
		initItem() {
			const { id } = getContext< { id: string } >();
			state.initCounts[ id ] = ( state.initCounts[ id ] ?? 0 ) + 1;
		},
	},
} );

// Drains preact's effect queue (useInit/useEffect) reliably: a macrotask
// plus two animation frames.
const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

const setup = async ( islandHtml: string ) => {
	document.body.innerHTML = `
		<div data-wp-interactive="${ NS }">
			${ islandHtml }
		</div>
	`;
	state.count = 0;
	state.initCounts = {};
	await hydrateRegions();
};

/* eslint-disable @wordpress/wp-global-usage */
const testGlobalThis = globalThis as typeof globalThis & {
	IS_GUTENBERG_PLUGIN?: boolean;
};
let originalIsGutenbergPlugin: boolean | undefined;

( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;

beforeEach( () => {
	document.body.innerHTML = '';
	originalIsGutenbergPlugin = testGlobalThis.IS_GUTENBERG_PLUGIN;
	testGlobalThis.IS_GUTENBERG_PLUGIN = false;
} );

afterEach( () => {
	testGlobalThis.IS_GUTENBERG_PLUGIN = originalIsGutenbergPlugin;
} );
/* eslint-enable @wordpress/wp-global-usage */

describe( 'renderHTML (tree-first)', () => {
	it( 'does not restore a deleted client-context property during an unrelated insertion', async () => {
		const namespace = 'test/deleted-context';
		store( namespace, {
			actions: {
				remove() {
					delete getContext< { value?: string } >().value;
				},
			},
		} );
		document.body.innerHTML = `<section data-wp-interactive="${ namespace }" data-wp-context='{ "value": "initial" }'><button data-wp-on--click="actions.remove">remove</button><span data-wp-text="context.value"></span><div id="context-slot"></div></section>`;
		await hydrateRegions();
		await flush();
		document.querySelector< HTMLButtonElement >( 'button' )!.click();
		await flush();
		expect( document.querySelector( 'span' ) ).toHaveTextContent( '' );
		renderHTML( '#context-slot', '<p>unrelated</p>' );
		await flush();
		expect( document.querySelector( 'span' ) ).toHaveTextContent( '' );
		expect( document.querySelector( '#context-slot' ) ).toHaveTextContent(
			'unrelated'
		);
	} );

	it( 'parses HTML, renders it into the container, and hydrates directives', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<button data-testid="btn" data-wp-on--click="actions.inc">0</button>'
		);
		await flush();

		const btn = document.querySelector(
			'[data-testid="btn"]'
		) as HTMLButtonElement;
		expect( btn ).not.toBeNull();
		btn.click();
		expect( state.count ).toBe( 1 );
	} );

	it( 'appends by default', async () => {
		await setup( '<div data-testid="feed"><p>a</p></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>b</p>'
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.children.length ).toBe( 2 );
		expect( feed?.children[ 1 ]?.textContent ).toBe( 'b' );
	} );

	it( 'prepends when mode is "prepend"', async () => {
		await setup( '<div data-testid="feed"><p>a</p></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>b</p>',
			{ mode: 'prepend' }
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.children[ 0 ]?.textContent ).toBe( 'b' );
		expect( feed?.children[ 1 ]?.textContent ).toBe( 'a' );
	} );

	it( 'replaces children when mode is "inner"', async () => {
		await setup( '<div data-testid="feed"><p>a</p></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>b</p>',
			{ mode: 'inner' }
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.children.length ).toBe( 1 );
		expect( feed?.children[ 0 ]?.textContent ).toBe( 'b' );
	} );

	it( 'inserts before the container when mode is "before"', async () => {
		await setup(
			'<div data-testid="target"></div><p data-testid="after">after</p>'
		);
		renderHTML(
			document.querySelector( '[data-testid="target"]' )!,
			'<p>before</p>',
			{ mode: 'before' }
		);
		await flush();
		const before = document.querySelector(
			'[data-testid="target"]'
		)!.previousElementSibling;
		expect( before?.textContent ).toBe( 'before' );
		expect(
			document.querySelector( '[data-testid="after"]' )
		).not.toBeNull();
	} );

	it( 'inserts after the container when mode is "after"', async () => {
		await setup(
			'<p data-testid="before">before</p><div data-testid="target"></div>'
		);
		renderHTML(
			document.querySelector( '[data-testid="target"]' )!,
			'<p>after</p>',
			{ mode: 'after' }
		);
		await flush();
		const after = document.querySelector(
			'[data-testid="target"]'
		)!.nextElementSibling;
		expect( after?.textContent ).toBe( 'after' );
		expect(
			document.querySelector( '[data-testid="before"]' )
		).not.toBeNull();
	} );

	it( 'replaces the container itself when mode is "replace"', async () => {
		await setup(
			'<div data-testid="wrap"><div data-testid="target">old</div></div>'
		);
		renderHTML(
			document.querySelector( '[data-testid="target"]' )!,
			'<p>new</p>',
			{ mode: 'replace' }
		);
		await flush();
		expect( document.querySelector( '[data-testid="target"]' ) ).toBeNull();
		const wrap = document.querySelector( '[data-testid="wrap"]' );
		expect( wrap?.children.length ).toBe( 1 );
		expect( wrap?.children[ 0 ]?.textContent ).toBe( 'new' );
	} );

	it( 'clears the container with empty HTML when mode is "inner"', async () => {
		await setup(
			'<div data-testid="feed"><p data-wp-on--click="actions.inc">a</p>text</div>'
		);
		renderHTML( '[data-testid="feed"]', '', { mode: 'inner' } );
		await flush();
		expect(
			document.querySelector( '[data-testid="feed"]' )?.childNodes
		).toHaveLength( 0 );
	} );

	it( 'removes the container with empty HTML when mode is "replace"', async () => {
		await setup(
			'<div data-testid="wrap"><div data-testid="target">old</div><p>keep</p></div>'
		);
		renderHTML( '[data-testid="target"]', '', { mode: 'replace' } );
		await flush();
		expect( document.querySelector( '[data-testid="target"]' ) ).toBeNull();
		expect(
			document.querySelector( '[data-testid="wrap"]' )?.textContent
		).toBe( 'keep' );
	} );

	it( 'leaves the container untouched with empty HTML in insertion modes', async () => {
		await setup( '<div data-testid="feed"><p>a</p></div>' );
		renderHTML( '[data-testid="feed"]', '' );
		renderHTML( '[data-testid="feed"]', '', { mode: 'prepend' } );
		await flush();
		expect(
			document.querySelector( '[data-testid="feed"]' )?.innerHTML
		).toBe( '<p>a</p>' );
	} );

	it( 'accepts a CSS selector for the container', async () => {
		await setup( '<div id="feed"></div>' );
		renderHTML( '#feed', '<p>hi</p>' );
		await flush();
		expect( document.querySelector( '#feed' )?.children.length ).toBe( 1 );
	} );

	it( 'throws when a selector matches no element', async () => {
		await setup( '<div></div>' );
		expect( () => renderHTML( '#nope', '<p>hi</p>' ) ).toThrow();
	} );

	it( 'inserts and hydrates multiple top-level sibling elements', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>a</p><p>b</p>'
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.children.length ).toBe( 2 );
	} );

	it( 'warns and does nothing when there is no island', async () => {
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		document.body.innerHTML = '<div data-testid="feed"></div>';
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>hi</p>'
		);
		expect( console ).toHaveWarned();
	} );

	it( 'renders into a container with its own data-wp-interactive (new island)', async () => {
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-testid="widget"></div>
		`;
		state.count = 0;
		await hydrateRegions();
		renderHTML(
			document.querySelector( '[data-testid="widget"]' )!,
			'<button data-testid="wbtn" data-wp-on--click="actions.inc">0</button>'
		);
		await flush();
		(
			document.querySelector(
				'[data-testid="wbtn"]'
			) as HTMLButtonElement
		 ).click();
		expect( state.count ).toBe( 1 );
	} );

	it( 'hydrates a plain fragment inside an existing island, inheriting its namespace and context', async () => {
		await setup(
			'<div data-testid="feed" data-wp-context=\'{ "n": 42 }\'></div>'
		);
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<span data-testid="ctx" data-wp-text="context.n"></span>'
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="ctx"]' )?.textContent
		).toBe( '42' );
	} );

	it( 'lets inserted content write through to the island context, and the island reacts', async () => {
		await setup(
			'<div data-wp-context=\'{ "n": 1 }\'>' +
				'<div data-testid="feed"></div>' +
				'<span data-testid="display" data-wp-text="context.n"></span>' +
				'</div>'
		);
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<button data-testid="bump" data-wp-on--click="actions.bump">bump</button>'
		);
		await flush();
		(
			document.querySelector(
				'[data-testid="bump"]'
			) as HTMLButtonElement
		 ).click();
		await flush();
		expect(
			document.querySelector( '[data-testid="display"]' )?.textContent
		).toBe( '2' );
	} );

	it( 'preserves state across re-renders (no re-init, no duplicate listeners)', async () => {
		await setup( '<div data-testid="feed"></div>' );
		const html =
			'<button data-testid="counter" data-wp-text="state.count" data-wp-on--click="actions.inc">0</button>';
		renderHTML( document.querySelector( '[data-testid="feed"]' )!, html );
		await flush();
		const counter = () =>
			document.querySelector(
				'[data-testid="counter"]'
			) as HTMLButtonElement;

		counter().click();
		counter().click();
		await flush();
		expect( counter() ).toHaveTextContent( '2' );

		// Re-render the same container with the same markup: the button must
		// NOT be re-initialized (its component instance is matched by
		// position), so the listener fires exactly once per click.
		renderHTML( document.querySelector( '[data-testid="feed"]' )!, html );
		await flush();
		counter().click();
		await flush();
		expect( counter() ).toHaveTextContent( '3' );
	} );

	it( 'repeated appends do not duplicate nodes or leak listeners', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<button data-testid="a" data-wp-on--click="actions.inc">a</button>'
		);
		await flush();
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<button data-testid="b" data-wp-on--click="actions.inc">b</button>'
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.children.length ).toBe( 2 );
		expect( state.count ).toBe( 0 );
		( feed?.children[ 0 ] as HTMLButtonElement ).click();
		( feed?.children[ 1 ] as HTMLButtonElement ).click();
		expect( state.count ).toBe( 2 );
	} );

	it( 'cleans up listeners of removed content on inner replacement', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<span data-testid="listener" data-wp-on-window--resize="actions.inc"></span>'
		);
		await flush();
		// Replace the container's children entirely.
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<p>new content</p>',
			{ mode: 'inner' }
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="listener"]' )
		).toBeNull();
		window.dispatchEvent( new Event( 'resize' ) );
		expect( state.count ).toBe( 0 );
	} );

	it( 'no longer keeps data-wp-ignore subtrees inert (directive removed upstream)', async () => {
		// The directive was removed upstream (#84098): an element carrying it
		// is hydrated like any other element and a warning is expected —
		// asserted below, not accidental noise. SCRIPT_DEBUG gates it.
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<div data-wp-ignore><span data-testid="inner" data-wp-text="state.text">raw</span></div>'
		);
		await flush();
		// The subtree IS hydrated now, so `data-wp-text` replaces the
		// server-rendered fallback instead of being skipped.
		expect(
			document.querySelector( '[data-testid="inner"]' )?.textContent
		).toBe( state.text );
		expect( console ).toHaveWarnedWith(
			'The data-wp-ignore directive has been removed. The element and its descendants are now hydrated like any other element. Please remove the attribute.'
		);
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
	} );

	it( 'runs data-wp-init on inserted content', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<span data-testid="inited" data-wp-init="actions.set7"></span>'
		);
		await flush();
		expect( state.count ).toBe( 7 );
	} );

	it( 'runs data-wp-watch on insertion and re-runs on state change', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<span data-testid="watched" data-wp-watch="actions.watchText"></span>'
		);
		await flush();
		expect( state.count ).toBe( 7 );
		state.text = 'x';
		await flush();
		expect( state.count ).toBe( 1 );
	} );

	it( 'renders a data-wp-each list inside inserted content', async () => {
		await setup( '<div data-testid="feed"></div>' );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<template data-wp-each="state.items"><li data-wp-text="context.item"></li></template>'
		);
		await flush();
		const feed = document.querySelector( '[data-testid="feed"]' );
		expect( feed?.querySelectorAll( 'li' ).length ).toBe( 2 );
		expect( feed?.querySelectorAll( 'li' )[ 1 ]?.textContent ).toBe( 'y' );
	} );

	describe( 'data-wp-each list items', () => {
		// The list renders its items from the template on every render, so
		// markup inserted into or around an item would not stay.
		const listMarkup = ( serverItems: boolean ) =>
			'<ul data-testid="list"><template data-wp-each="state.items"><li data-wp-text="context.item"></li></template>' +
			( serverItems
				? `<li data-wp-each-child="${ NS }::state.items">x</li><li data-wp-each-child="${ NS }::state.items">y</li>`
				: '' ) +
			'</ul>';

		it.each( [
			[ 'append', 'a server-rendered', true ],
			[ 'inner', 'a server-rendered', true ],
			[ 'after', 'a server-rendered', true ],
			[ 'replace', 'a server-rendered', true ],
			[ 'append', 'a template-rendered', false ],
			[ 'inner', 'a template-rendered', false ],
			[ 'after', 'a template-rendered', false ],
			[ 'replace', 'a template-rendered', false ],
		] as const )(
			'%s on %s item returns false and leaves the list untouched',
			async ( mode, _, serverItems ) => {
				await setup( listMarkup( serverItems ) );
				await flush();
				const list = document.querySelector( '[data-testid="list"]' )!;
				const before = list.innerHTML;
				const firstItem = list.querySelector( 'li' )!;

				expect(
					renderHTML( firstItem, '<b data-testid="added">added</b>', {
						mode,
					} )
				).toBe( false );
				await flush();

				expect( list.innerHTML ).toBe( before );
				expect(
					document.querySelector( '[data-testid="added"]' )
				).toBeNull();
			}
		);

		// `warn()` logs each message once per page, so one case checks it.
		it( 'warns that the container is a data-wp-each item', async () => {
			await setup( listMarkup( true ) );
			await flush();
			// eslint-disable-next-line @wordpress/wp-global-usage
			( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;

			renderHTML(
				document.querySelector( '[data-testid="list"] li' )!,
				'<b>added</b>'
			);

			expect( console ).toHaveWarnedWith(
				expect.stringContaining( 'an item of a data-wp-each list' )
			);
			// eslint-disable-next-line @wordpress/wp-global-usage
			( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
		} );

		it( 'still accepts markup appended beside the list', async () => {
			await setup(
				`<div data-testid="host">${ listMarkup( true ) }</div>`
			);
			await flush();

			expect(
				renderHTML(
					'[data-testid="host"]',
					'<p data-testid="added">added</p>'
				)
			).toBe( true );
			await flush();

			expect(
				document.querySelector( '[data-testid="added"]' )
			).toHaveTextContent( 'added' );
			expect(
				document.querySelectorAll( '[data-testid="list"] li' )
			).toHaveLength( 2 );
		} );
	} );

	it( 'scopes context writes to content with its own data-wp-context, leaving the island unaffected', async () => {
		await setup(
			'<div data-wp-context=\'{ "n": 1 }\'>' +
				'<div data-testid="feed"></div>' +
				'<span data-testid="display" data-wp-text="context.n"></span>' +
				'</div>'
		);
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<div data-wp-context=\'{ "n": 100 }\'>' +
				'<button data-testid="bump" data-wp-on--click="actions.bump">bump</button>' +
				'<span data-testid="local" data-wp-text="context.n"></span>' +
				'</div>'
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="local"]' )?.textContent
		).toBe( '100' );
		(
			document.querySelector(
				'[data-testid="bump"]'
			) as HTMLButtonElement
		 ).click();
		await flush();
		expect(
			document.querySelector( '[data-testid="local"]' )?.textContent
		).toBe( '101' );
		// The island's context is unaffected.
		expect(
			document.querySelector( '[data-testid="display"]' )?.textContent
		).toBe( '1' );
	} );

	it( 'hydrates nested islands inside inserted content', async () => {
		await setup( '<div data-testid="feed"></div>' );
		store( 'test/tree-first-nested', {
			state: { n: 5 },
		} );
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			`<div data-wp-interactive="test/tree-first-nested">
				<span data-testid="nested" data-wp-text="state.n"></span>
			</div>`
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="nested"]' )?.textContent
		).toBe( '5' );
	} );
} );

describe( 'nested islands (targeting a container inside one)', () => {
	it( 'does not create a second tree for the nested island (no re-init of its SSR content)', async () => {
		const { state: nestedState } = store( 'test/tree-first-nested-dup', {
			state: { count: 0, initCount: 0 },
			actions: {
				inc() {
					nestedState.count += 1;
				},
				initOnce() {
					nestedState.initCount += 1;
				},
			},
		} );
		document.body.innerHTML = `
			<div data-wp-interactive="test/tree-first-outer">
				<div data-wp-interactive="test/tree-first-nested-dup">
					<span data-testid="ssr-init" data-wp-init="actions.initOnce"></span>
					<div data-testid="container"></div>
				</div>
			</div>
		`;
		await hydrateRegions();
		await flush();

		// The nested island's SSR content initialized exactly once: the outer
		// island's tree descends into the nested island and owns it.
		expect( nestedState.initCount ).toBe( 1 );

		renderHTML(
			document.querySelector( '[data-testid="container"]' )!,
			'<button data-testid="nested-btn" data-wp-on--click="actions.inc">inc</button>'
		);
		await flush();

		// Using the NEAREST island (the nested one) as the tree owner would
		// create a SECOND fragment and hydrate the nested island again,
		// re-running its data-wp-init.
		expect( nestedState.initCount ).toBe( 1 );

		// The inserted button is interactive.
		(
			document.querySelector(
				'[data-testid="nested-btn"]'
			) as HTMLButtonElement
		 ).click();
		expect( nestedState.count ).toBe( 1 );
	} );

	it( 'content inside a nested island resolves the nested namespace', async () => {
		store( 'test/tree-first-nested-ns', {
			state: { label: 'nested' },
		} );
		document.body.innerHTML = `
			<div data-wp-interactive="test/tree-first-outer">
				<div data-wp-interactive="test/tree-first-nested-ns">
					<div data-testid="container"></div>
				</div>
			</div>
		`;
		await hydrateRegions();
		renderHTML(
			document.querySelector( '[data-testid="container"]' )!,
			'<span data-testid="ns" data-wp-text="state.label"></span>'
		);
		await flush();
		expect(
			document.querySelector( '[data-testid="ns"]' )?.textContent
		).toBe( 'nested' );
	} );
} );

describe( 'text nodes in mixed content', () => {
	it( 'text nodes mixed with elements survive re-renders by identity', async () => {
		store( 'test/comp-C4', { state: { v: 'V', w: 'W' } } );
		document.body.innerHTML =
			'<div data-wp-interactive="test/comp-C4"><div data-testid="parent"></div></div>';
		await hydrateRegions();
		const parent = document.querySelector(
			'[data-testid="parent"]'
		) as HTMLElement;

		renderHTML(
			parent,
			'hello <span data-testid="s" data-wp-text="state.v"></span> world'
		);
		expect( parent.childNodes.length ).toBe( 3 );
		renderHTML(
			parent,
			'<span data-testid="t" data-wp-text="state.w"></span> tail'
		);
		expect( parent.childNodes.length ).toBe( 5 );
		const s = parent.childNodes[ 1 ];
		const t = parent.childNodes[ 3 ];
		expect( ( parent.childNodes[ 0 ] as Text ).nodeValue ).toBe( 'hello ' );
		expect( parent.childNodes[ 1 ] ).toBe( s );
		expect( ( parent.childNodes[ 2 ] as Text ).nodeValue ).toBe( ' world' );
		expect( parent.childNodes[ 3 ] ).toBe( t );
		expect( ( parent.childNodes[ 4 ] as Text ).nodeValue ).toBe( ' tail' );

		// Re-render the FIRST fragment (same HTML) via `inner`. Text nodes
		// carry no key and match positionally, so they survive BY IDENTITY
		// (recreating them would break caret/selection in live text). The
		// span has no data-wp-key, so it gets a synthetic key and
		// mounts fresh. The second fragment (t/tail) is unmounted by the
		// inner swap.
		const helloText = parent.childNodes[ 0 ];
		const worldText = parent.childNodes[ 2 ];

		renderHTML(
			parent,
			'hello <span data-testid="s" data-wp-text="state.v"></span> world',
			{ mode: 'inner' }
		);

		expect( parent.childNodes.length ).toBe( 3 );
		expect( parent.childNodes[ 0 ] ).toBe( helloText );
		expect( ( parent.childNodes[ 0 ] as Text ).nodeValue ).toBe( 'hello ' );
		expect( parent.childNodes[ 1 ] ).not.toBe( s );
		expect( parent.childNodes[ 1 ] ).toHaveTextContent( 'V' );
		expect( parent.childNodes[ 2 ] ).toBe( worldText );
		expect( ( parent.childNodes[ 2 ] as Text ).nodeValue ).toBe( ' world' );
	} );
} );

describe( 'container lookup', () => {
	it( 'does not locate an element removed by a splice and re-inserted raw', async () => {
		await setup(
			'<div data-testid="outer"><div data-testid="victim">v</div></div>'
		);
		const victim = document.querySelector( '[data-testid="victim"]' );
		renderHTML( '[data-testid="outer"]', '<p>new</p>', {
			mode: 'inner',
		} );
		await flush();
		const outer = document.querySelector( '[data-testid="outer"]' );
		expect( outer?.children.length ).toBe( 1 );
		expect( outer?.children[ 0 ]?.textContent ).toBe( 'new' );

		// Raw re-insertion of the removed element (unsupported territory):
		// the element is in the DOM but not in the tree, so renderHTML must
		// not find it instead of corrupting the tree.
		outer?.appendChild( victim as Node );
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = true;
		renderHTML( victim as Element, '<p>x</p>' );
		expect( console ).toHaveWarned();
		// eslint-disable-next-line @wordpress/wp-global-usage
		( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;

		// The tree is still consistent: the failed splice left the DOM alone
		// and the island still accepts splices.
		expect( outer?.children[ 0 ]?.textContent ).toBe( 'new' );
		renderHTML( '[data-testid="outer"]', '<p>ok</p>' );
		await flush();
		expect( outer?.textContent ).toContain( 'ok' );
	} );

	it( 'locates a container nested in a plain sibling after a splice elsewhere', async () => {
		// The plain wrapper has no directives, so the first splice reuses its
		// vnode via Preact's element bailout.
		await setup(
			'<ul data-testid="a"></ul>' + '<div><ul data-testid="b"></ul></div>'
		);
		renderHTML( '[data-testid="a"]', '<li>1</li>' );
		renderHTML( '[data-testid="b"]', '<li>2</li>' );
		await flush();
		expect(
			document.querySelector( '[data-testid="a"]' )?.textContent
		).toBe( '1' );
		expect(
			document.querySelector( '[data-testid="b"]' )?.textContent
		).toBe( '2' );
	} );

	it( 'locates a container nested inside an item that existed before an append', async () => {
		// "Load more" into the feed, then add a comment to the first item.
		await setup(
			'<div data-testid="feed">' +
				'<article><div><ul data-testid="comments-0"></ul></div></article>' +
				'</div>'
		);
		renderHTML(
			'[data-testid="feed"]',
			'<article><div><ul data-testid="comments-1"></ul></div></article>'
		);
		renderHTML( '[data-testid="comments-0"]', '<li>comment</li>' );
		await flush();
		expect(
			document.querySelector( '[data-testid="comments-0"]' )?.textContent
		).toBe( 'comment' );
		expect(
			document.querySelectorAll( '[data-testid="feed"] > article' )
		).toHaveLength( 2 );
	} );

	it( 'locates a container rendered inside directive wrappers', async () => {
		await setup(
			'<div data-wp-context=\'{ "n": 1 }\'>' +
				'<section data-wp-class--x="state.count"><ul data-testid="list"></ul></section>' +
				'</div>'
		);
		renderHTML( '[data-testid="list"]', '<li>1</li>' );
		renderHTML( '[data-testid="list"]', '<li>2</li>' );
		await flush();
		expect(
			document.querySelector( '[data-testid="list"]' )?.textContent
		).toBe( '12' );
	} );
} );

// Every item carries a context id + data-wp-init that tallies into
// `state.initCounts`. A correct splice keeps each mounted item's identity
// (same element object, held refs still valid) and runs init exactly once.
const item = ( key: string, id: string, label: string ) =>
	`<div data-wp-key="${ key }" data-wp-context='{ "id": "${ id }" }' data-wp-init="actions.initItem">${ label }</div>`;
const unkeyedItem = ( id: string, label: string ) =>
	`<div data-wp-context='{ "id": "${ id }" }' data-wp-init="actions.initItem">${ label }</div>`;
const idItem = ( id: string, label: string ) =>
	`<div id="${ id }" data-wp-context='{ "id": "${ id }" }' data-wp-init="actions.initItem">${ label }</div>`;

// Item with a nested child that has its own init: used
// to verify that splicing INTO an item's subtree does not remount the item
// (its key must survive the path rebuild) and does not re-run any init.
const keyedNested = (
	key: string,
	id: string,
	label: string,
	childId: string,
	childLabel: string
) =>
	`<div data-wp-key="${ key }" data-wp-context='{ "id": "${ id }" }' data-wp-init="actions.initItem">${ label }<span data-wp-context='{ "id": "${ childId }" }' data-wp-init="actions.initItem">${ childLabel }</span></div>`;
const unkeyedNested = (
	id: string,
	label: string,
	childId: string,
	childLabel: string
) =>
	`<div data-wp-context='{ "id": "${ id }" }' data-wp-init="actions.initItem">${ label }<span data-wp-context='{ "id": "${ childId }" }' data-wp-init="actions.initItem">${ childLabel }</span></div>`;

describe( 'data-wp-key and list identity across modes', () => {
	// Preact reconciles a position by KEY when keys are present and by INDEX
	// when they are not. An unkeyed index-shifting splice (prepend/before/
	// after) would therefore diff each new vnode against the WRONG old
	// vnode. renderHTML keys every new vnode: a user `data-wp-key` wins,
	// then a unique synthetic key except for append (see spliceIntoTree),
	// so the unkeyed variants below assert that the new item
	// mounts fresh (its data-wp-init runs), and preact's skew re-aligns the
	// existing items to their old partners (element identity + init counts
	// preserved). The keyed variants remain the baseline; the auto-key gaps
	// (refresh/reorder/dedup semantics) are in the next describe block.
	it( 'keyed prepend preserves element identity and init counts', async () => {
		await setup( `${ item( 'a', 'a', 'a' ) }${ item( 'b', 'b', 'b' ) }` );
		// `setup` wraps the markup directly in the island element, which is
		// therefore the list container.
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];

		renderHTML( feed, item( 'new', 'new', 'new' ), { mode: 'prepend' } );
		await flush();

		expect( feed.children.length ).toBe( 3 );
		expect( feed!.children[ 0 ]?.textContent ).toBe( 'new' );
		expect( feed!.children[ 1 ] ).toBe( aEl );
		expect( feed!.children[ 2 ] ).toBe( bEl );
		expect( state.initCounts ).toEqual( { new: 1, a: 1, b: 1 } );
	} );

	it( 'unkeyed prepend gets a synthetic key: new item mounts fresh, existing items keep identity', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }`
		);
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];

		renderHTML( feed, unkeyedItem( 'new', 'new' ), { mode: 'prepend' } );
		await flush();

		// Without the synthetic key, the new item would be absorbed into
		// `a`'s element (held ref rendered 'new', init swallowed) and `b`
		// would re-initialize.
		expect( feed.children.length ).toBe( 3 );
		expect( feed.children[ 0 ]?.textContent ).toBe( 'new' );
		expect( feed.children[ 1 ] ).toBe( aEl );
		expect( feed.children[ 2 ] ).toBe( bEl );
		expect( state.initCounts ).toEqual( { new: 1, a: 1, b: 1 } );
	} );

	it( 'append is safe without keys', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }`
		);
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];

		renderHTML( feed, unkeyedItem( 'c', 'c' ) );
		await flush();

		// Appending shifts no existing index, so unchanged vnodes keep their
		// positions: preact bails out on the shared subtree and nothing
		// remounts or re-inits.
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 1 ] ).toBe( bEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 1, c: 1 } );
	} );

	it( 'keyed before/after around a middle item preserve identity', async () => {
		await setup(
			`${ item( 'a', 'a', 'a' ) }${ item( 'b', 'b', 'b' ) }${ item(
				'c',
				'c',
				'c'
			) }`
		);
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];
		const cEl = feed.children[ 2 ];

		renderHTML( bEl, item( 'x', 'x', 'x' ), { mode: 'before' } );
		renderHTML( bEl, item( 'y', 'y', 'y' ), { mode: 'after' } );
		await flush();

		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'a',
			'x',
			'b',
			'y',
			'c',
		] );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 2 ] ).toBe( bEl );
		expect( feed.children[ 4 ] ).toBe( cEl );
		expect( state.initCounts ).toEqual( {
			a: 1,
			b: 1,
			c: 1,
			x: 1,
			y: 1,
		} );
	} );

	it( 'unkeyed before gets a synthetic key: new item mounts fresh, existing items keep identity', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem(
				'b',
				'b'
			) }${ unkeyedItem( 'c', 'c' ) }`
		);
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];
		const cEl = feed.children[ 2 ];

		renderHTML( bEl, unkeyedItem( 'x', 'x' ), { mode: 'before' } );
		await flush();

		// Without the synthetic key, `b`'s element would absorb 'x' and `c`
		// would re-initialize.
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'a',
			'x',
			'b',
			'c',
		] );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 2 ] ).toBe( bEl );
		expect( feed.children[ 3 ] ).toBe( cEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 1, c: 1, x: 1 } );
	} );

	it( 'keyed replace with a new key mounts the replacement fresh', async () => {
		await setup(
			`${ item( 'a', 'a', 'a' ) }${ item( 'b', 'b', 'b' ) }${ item(
				'c',
				'c',
				'c'
			) }`
		);
		// useInit effects flush after paint. If the splice ran before that
		// flush, the replaced item's pending hydration init would be dropped
		// with its unmount (preact discards deferred callbacks of unmounted
		// components). Flush first so the assertion documents the stable
		// semantics: every item init'd exactly once.
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];
		const cEl = feed.children[ 2 ];

		renderHTML( bEl, item( 'b2', 'b2', 'b2' ), { mode: 'replace' } );
		await flush();

		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'a',
			'b2',
			'c',
		] );
		expect( feed.children[ 1 ] ).not.toBe( bEl );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 2 ] ).toBe( cEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 1, c: 1, b2: 1 } );
	} );

	it( 'unkeyed replace mounts the replacement fresh', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem(
				'b',
				'b'
			) }${ unkeyedItem( 'c', 'c' ) }`
		);
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];
		const cEl = feed.children[ 2 ];

		renderHTML( bEl, unkeyedItem( 'b2', 'b2' ), { mode: 'replace' } );
		await flush();

		// The replacement has no data-wp-key, so it gets a synthetic
		// key and cannot be matched with the old element by position: it
		// mounts fresh, with its own context and init. Its siblings keep
		// their identity.
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'a',
			'b2',
			'c',
		] );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 1 ] ).not.toBe( bEl );
		expect( feed.children[ 2 ] ).toBe( cEl );
		expect( state.initCounts.b2 ).toBe( 1 );
	} );

	it( 'keyed inner mounts fresh', async () => {
		await setup( `${ item( 'a', 'a', 'a' ) }${ item( 'b', 'b', 'b' ) }` );
		// Same deferred-effect note as the keyed replace test above.
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];

		renderHTML( feed, item( 'z', 'z', 'z' ), { mode: 'inner' } );
		await flush();

		expect( feed.children.length ).toBe( 1 );
		expect( feed.children[ 0 ] ).not.toBe( aEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 1, z: 1 } );
	} );

	it( 'unkeyed inner renders the new content with its own context', async () => {
		// data-wp-context merges a new value into an existing client context
		// without overwriting it, so reusing the old item by position would
		// keep showing the old item's data.
		await setup(
			'<ul data-testid="list"><li data-wp-context=\'{ "id": "old" }\' data-wp-text="context.id"></li></ul>'
		);
		await flush();

		renderHTML(
			'[data-testid="list"]',
			'<li data-wp-context=\'{ "id": "new" }\' data-wp-text="context.id"></li>',
			{ mode: 'inner' }
		);
		await flush();

		expect(
			document.querySelector( '[data-testid="list"]' )
		).toHaveTextContent( 'new' );
	} );

	it( 'unkeyed inner mounts the new content fresh', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }`
		);
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];

		renderHTML( feed, unkeyedItem( 'z', 'z' ), { mode: 'inner' } );
		await flush();

		// The new content has no data-wp-key, so it gets a synthetic
		// key: it mounts fresh instead of reusing `a`'s element, and its
		// data-wp-init runs.
		expect( feed.children.length ).toBe( 1 );
		expect( feed.children[ 0 ] ).not.toBe( aEl );
		expect( feed.children[ 0 ] ).toHaveTextContent( 'z' );
		expect( state.initCounts.z ).toBe( 1 );
	} );
} );

// KNOWN-LIMITATION TESTS in this block are marked with a `KNOWN LIMITATION`
// prefix. They document behavior that is deliberate but imperfect — the
// auto-key mechanism cannot fix them (per-parse keys can never match across
// parses, and a key distinguishes, it does not merge). They pin the gaps so
// a change in behavior is noticed, not so the behavior is endorsed.
describe( 'explicit and synthetic keys: cross-splice, refresh, and dedup behavior', () => {
	for ( const identity of [ 'data-wp-key', 'none' ] ) {
		it( `${ identity } refresh has the documented context, init and focus lifetime`, async () => {
			const attribute = identity === 'none' ? '' : `${ identity }="card"`;
			const markup = ( count: number ) =>
				`<button ${ attribute } data-wp-context='{ "id": "card", "n": ${ count } }' data-wp-init="actions.initItem" data-wp-on--click="actions.bump" data-wp-text="context.n"></button>`;
			await setup( `<div data-testid="refresh">${ markup( 1 ) }</div>` );
			await flush();
			const container = document.querySelector(
				'[data-testid="refresh"]'
			)!;
			const original = container.querySelector( 'button' )!;
			original.click();
			original.focus();
			await flush();
			expect( original ).toHaveTextContent( '2' );
			expect( original ).toHaveFocus();
			renderHTML( container, markup( 9 ), { mode: 'inner' } );
			await flush();
			const refreshed = container.querySelector( 'button' )!;
			expect( refreshed === original ).toBe( identity === 'data-wp-key' );
			expect( refreshed ).toHaveTextContent(
				identity === 'data-wp-key' ? '2' : '9'
			);
			expect( state.initCounts.card ).toBe(
				identity === 'data-wp-key' ? 1 : 2
			);
			expect( refreshed.ownerDocument.activeElement === refreshed ).toBe(
				identity === 'data-wp-key'
			);
		} );
	}

	it( 'successive unkeyed splices accumulate with all identities preserved', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }`
		);
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];

		renderHTML( feed, unkeyedItem( 'x', 'x' ), { mode: 'prepend' } );
		await flush();
		renderHTML( feed, unkeyedItem( 'y', 'y' ), { mode: 'prepend' } );
		await flush();

		// Each synthetic key lives on its vnode, which the next splice
		// carries by reference — so earlier splices' keys still match.
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'y',
			'x',
			'a',
			'b',
		] );
		expect( feed.children[ 2 ] ).toBe( aEl );
		expect( feed.children[ 3 ] ).toBe( bEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 1, x: 1, y: 1 } );
	} );

	it( 'inner refresh of unkeyed items remounts them all (use data-wp-key to keep identity)', async () => {
		await setup(
			`${ unkeyedItem( 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }`
		);
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		renderHTML( feed, unkeyedItem( 'new', 'new' ), { mode: 'prepend' } );
		await flush();
		const newEl = feed.children[ 0 ];
		const aEl = feed.children[ 1 ];
		const bEl = feed.children[ 2 ];

		// Re-fetch of the same three entities, refreshed via inner. None of
		// this content has a data-wp-key, so every item gets a fresh
		// synthetic key and nothing matches the old items.
		renderHTML(
			feed,
			`${ unkeyedItem( 'new', 'new' ) }${ unkeyedItem(
				'a',
				'a'
			) }${ unkeyedItem( 'b', 'b' ) }`,
			{ mode: 'inner' }
		);
		await flush();

		// Every item mounts fresh, with its own context and init: identity
		// is lost, but never misattributed to another item's element. Use
		// data-wp-key on dynamic list content that needs stable identity.
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'new',
			'a',
			'b',
		] );
		expect( feed.children[ 0 ] ).not.toBe( newEl );
		expect( feed.children[ 1 ] ).not.toBe( aEl );
		expect( feed.children[ 2 ] ).not.toBe( bEl );
		expect( state.initCounts ).toEqual( { new: 2, a: 2, b: 2 } );
	} );

	it( 'KNOWN LIMITATION: same entity delivered twice duplicates when it has no stable key (no dedup)', async () => {
		await setup( unkeyedItem( 'a', 'a' ) );
		const feed = document.querySelector( '[data-wp-interactive]' )!;

		// A race: the same post arrives via push AND initial fetch. The
		// item has no data-wp-key, so each delivery gets a fresh SYNTHETIC key —
		// distinctness, not identity: the second delivery mounts as a duplicate.
		renderHTML( feed, unkeyedItem( 'a', 'a' ), { mode: 'prepend' } );
		await flush();

		expect( feed.children.length ).toBe( 2 );
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'a',
			'a',
		] );
		expect( state.initCounts.a ).toBe( 2 );
	} );

	it( 'id-only items remount on inner refresh regardless of how they were inserted', async () => {
		await setup( `${ idItem( 'a', 'a' ) }${ idItem( 'b', 'b' ) }` );
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		renderHTML( feed, idItem( 'x', 'x' ), { mode: 'prepend' } );
		await flush();
		const xEl = feed.children[ 0 ];

		// An id is not a key during hydration or insertion. The refresh
		// assigns new synthetic keys and mounts every item fresh.
		renderHTML(
			feed,
			`${ idItem( 'x', 'x' ) }${ idItem( 'a', 'a' ) }${ idItem(
				'b',
				'b'
			) }`,
			{ mode: 'inner' }
		);
		await flush();

		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'x',
			'a',
			'b',
		] );
		expect( feed.children[ 0 ] ).not.toBe( xEl );
		expect( state.initCounts ).toEqual( { a: 2, b: 2, x: 2 } );
	} );

	it( 'keyed and unkeyed items coexist in one list with identity preserved', async () => {
		await setup(
			`${ item( 'a', 'a', 'a' ) }` + // data-wp-key → key 'a'
				`${ unkeyedItem( 'c', 'c' ) }` // no key in tree
		);
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const cEl = feed.children[ 1 ];

		// Prepend an unkeyed item (synthetic key) and a keyed one. The mixed
		// key types must not collide or absorb each other: preact 10.29
		// matches key-to-key (null==null for unkeyed), so they coexist.
		renderHTML( feed, unkeyedItem( 'd', 'd' ), { mode: 'prepend' } );
		renderHTML( feed, item( 'f', 'f', 'f' ), { mode: 'prepend' } );
		await flush();

		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'f',
			'd',
			'a',
			'c',
		] );
		expect( feed.children[ 2 ] ).toBe( aEl );
		expect( feed.children[ 3 ] ).toBe( cEl );
		expect( state.initCounts ).toEqual( { a: 1, c: 1, d: 1, f: 1 } );
	} );

	it( 'mixed refresh retains only explicit data-wp-key identity', async () => {
		await setup( `${ item( 'a', 'a', 'a' ) }${ unkeyedItem( 'b', 'b' ) }` );
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const bEl = feed.children[ 1 ];
		renderHTML( feed, unkeyedItem( 'd', 'd' ), { mode: 'prepend' } );
		await flush();
		const dEl = feed.children[ 0 ];

		// Server re-fetch of the same three entities, same order, via inner.
		renderHTML(
			feed,
			`${ unkeyedItem( 'd', 'd' ) }${ item(
				'a',
				'a',
				'a'
			) }${ unkeyedItem( 'b', 'b' ) }`,
			{ mode: 'inner' }
		);
		await flush();

		// Only the explicit key matches across parses. Other items mount fresh.
		expect( [ ...feed.children ].map( ( c ) => c.textContent ) ).toEqual( [
			'd',
			'a',
			'b',
		] );
		expect( feed.children[ 0 ] ).not.toBe( dEl );
		expect( feed.children[ 1 ] ).toBe( aEl );
		expect( feed.children[ 2 ] ).not.toBe( bEl );
		expect( state.initCounts ).toEqual( { a: 1, b: 2, d: 2 } );
	} );

	it( 'splicing into a data-wp-key SSR item keeps its identity and nested content (no re-init)', async () => {
		await setup(
			`${ keyedNested( 'a', 'a', 'a', 'a-child', 'ac' ) }${ item(
				'b',
				'b',
				'b'
			) }`
		);
		await flush();
		const feed = document.querySelector( '[data-wp-interactive]' )!;
		const aEl = feed.children[ 0 ];
		const childEl = aEl.querySelector( 'span' )!;
		const bEl = feed.children[ 1 ];

		// Splice INTO the nested child of the keyed item. The rebuild path
		// runs through the item's Directives wrapper (which carries the
		// key) and both nested elements. If the wrapper's key is lost,
		// preact remounts the whole item: element replaced, its nested
		// child re-inited, its init re-run. The sibling `b` is OFF the
		// path — carried by reference, so it must be untouched either way.
		renderHTML(
			childEl as Element,
			'<span data-wp-context=\'{ "id": "x" }\' data-wp-init="actions.initItem">x</span>'
		);
		await flush();

		expect( feed.children.length ).toBe( 2 );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( feed.children[ 1 ] ).toBe( bEl );
		expect( aEl.querySelector( 'span' ) ).toBe( childEl );
		expect( childEl.lastElementChild?.textContent ).toBe( 'x' );
		expect( state.initCounts ).toEqual( {
			a: 1,
			'a-child': 1,
			b: 1,
			x: 1,
		} );
	} );

	it( 'splicing into a synthetic-keyed item keeps its identity and nested content', async () => {
		await setup( '<div data-testid="feed"></div>' );
		const feed = document.querySelector( '[data-testid="feed"]' )!;
		renderHTML( feed, unkeyedNested( 'a', 'a', 'a-child', 'ac' ), {
			mode: 'prepend',
		} );
		await flush();
		const aEl = feed.children[ 0 ];
		const childEl = aEl.querySelector( 'span' )!;

		// The Directives wrapper carries the synthetic key, and the rebuild
		// must keep it — otherwise the item remounts and its nested child
		// re-inits.
		renderHTML(
			childEl as Element,
			'<span data-wp-context=\'{ "id": "x" }\' data-wp-init="actions.initItem">x</span>'
		);
		await flush();

		expect( feed.children.length ).toBe( 1 );
		expect( feed.children[ 0 ] ).toBe( aEl );
		expect( aEl.querySelector( 'span' ) ).toBe( childEl );
		expect( childEl.lastElementChild?.textContent ).toBe( 'x' );
		expect( state.initCounts ).toEqual( { a: 1, 'a-child': 1, x: 1 } );
	} );

	it( 'inserting below a directive-carrying parent does not re-run its init (or its siblings)', async () => {
		await setup(
			'<div data-wp-context=\'{ "id": "parent" }\' data-wp-init="actions.initItem">' +
				'<div data-testid="feed"></div>' +
				'</div>' +
				'<div data-wp-context=\'{ "id": "sibling" }\' data-wp-init="actions.initItem">sib</div>'
		);
		await flush();
		expect( state.initCounts ).toEqual( { parent: 1, sibling: 1 } );
		const island = document.querySelector( '[data-wp-interactive]' )!;
		const sibEl = island.children[ 1 ];

		// The parent's Directives wrapper is rebuilt (unkeyed → matched
		// positionally → instance reused, init not re-run) and the sibling
		// is off-path (carried by reference). Both must keep identity.
		renderHTML(
			document.querySelector( '[data-testid="feed"]' )!,
			'<span>x</span>'
		);
		await flush();

		expect( state.initCounts ).toEqual( { parent: 1, sibling: 1 } );
		expect( island.children[ 1 ] ).toBe( sibEl );
	} );
} );

describe( 'islands that are not hydrated yet', () => {
	it( 'hydrates the island once when renderHTML runs before hydrateRegions', async () => {
		// e.g. renderHTML called from another island's data-wp-init, or from
		// a module that runs before hydration reaches this island.
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }">
				<button data-testid="btn" data-wp-context='{ "id": "btn" }' data-wp-init="actions.initItem" data-wp-on--click="actions.inc">b</button>
				<ul data-testid="list"></ul>
			</div>
		`;
		state.count = 0;
		state.initCounts = {};
		renderHTML( '[data-testid="list"]', '<li>x</li>' );
		await hydrateRegions();
		await flush();

		expect( state.initCounts ).toEqual( { btn: 1 } );
		expect(
			document.querySelector( '[data-testid="list"]' )?.textContent
		).toBe( 'x' );
		(
			document.querySelector( '[data-testid="btn"]' ) as HTMLButtonElement
		 ).click();
		expect( state.count ).toBe( 1 );

		// The on-demand hydration keeps the island usable for later splices.
		renderHTML( '[data-testid="list"]', '<li>y</li>' );
		await flush();
		expect(
			document.querySelector( '[data-testid="list"]' )?.textContent
		).toBe( 'xy' );
	} );
} );

describe( 'context provider value across splices', () => {
	const CONTEXT_NS = 'test/tree-first-context';
	let renders = 0;
	store( CONTEXT_NS, {
		callbacks: {
			// Not reactive: counts how many times the directive is rendered.
			countRender() {
				renders += 1;
				return 'x';
			},
		},
	} );

	it( 'a splice below a data-wp-context ancestor does not re-render unrelated descendants', async () => {
		const others = Array.from(
			{ length: 20 },
			() => '<p data-wp-text="callbacks.countRender"></p>'
		).join( '' );
		document.body.innerHTML = `
			<div data-wp-interactive="${ CONTEXT_NS }" data-wp-context='{ "a": 1 }'>
				<div>${ others }</div>
				<ul data-testid="list"></ul>
			</div>
		`;
		await hydrateRegions();
		await flush();
		renders = 0;

		renderHTML( '[data-testid="list"]', '<li>x</li>' );
		await flush();

		expect(
			document.querySelector( '[data-testid="list"]' )?.textContent
		).toBe( 'x' );
		expect( renders ).toBe( 0 );
	} );
} );

describe( 'renderHTML into a disconnected container', () => {
	it( 'returns false when the container was removed by an earlier swap', async () => {
		await setup(
			'<div data-testid="feed"><p data-testid="old">old</p></div>'
		);
		const old = document.querySelector( '[data-testid="old"]' )!;
		renderHTML( '[data-testid="feed"]', '<p>new</p>', { mode: 'inner' } );
		await flush();

		expect( renderHTML( old, '<span>late</span>' ) ).toBe( false );
	} );

	it( 'returns false when the container was removed with its island', async () => {
		await setup( '<div data-testid="feed"></div>' );
		const feed = document.querySelector( '[data-testid="feed"]' )!;
		document.querySelector( '[data-wp-interactive]' )!.remove();

		expect( renderHTML( feed, '<span>late</span>' ) ).toBe( false );
	} );
} );

describe( 'renderHTML with inline event handler attributes', () => {
	it.each( [
		'<button onclick="void 0">top level</button>',
		'<p><img src="" onerror="void 0"></p>',
	] )( 'rejects %s without rendering it', async ( html ) => {
		await setup( '<div data-testid="feed"></div>' );
		const feed = document.querySelector( '[data-testid="feed"]' )!;

		let result: boolean | undefined;
		expect( () => {
			result = renderHTML( feed, html );
		} ).not.toThrow();
		await flush();
		expect( result ).toBe( false );
		expect( feed ).toBeEmptyDOMElement();
	} );
} );

describe( 'renderHTML below elements with directives', () => {
	const PATH_NS = 'test/tree-first/path-directives';
	const { state: pathState } = store( PATH_NS, {
		state: { clicks: 0, color: 'red' },
		actions: {
			click() {
				pathState.clicks += 1;
			},
		},
	} );

	const setupPath = async ( html: string ) => {
		document.body.innerHTML = `<div data-wp-interactive="${ PATH_NS }">${ html }</div>`;
		pathState.clicks = 0;
		pathState.color = 'red';
		await hydrateRegions();
		await flush();
	};

	it( 'runs a data-wp-on handler on the container once per event after appends', async () => {
		await setupPath(
			'<ul data-testid="list" data-wp-on--click="actions.click"></ul>'
		);
		renderHTML( '[data-testid="list"]', '<li>a</li>' );
		await flush();
		renderHTML( '[data-testid="list"]', '<li>b</li>' );
		await flush();

		document
			.querySelector< HTMLElement >( '[data-testid="list"]' )!
			.click();
		expect( pathState.clicks ).toBe( 1 );
	} );

	it( 'runs a delegating ancestor data-wp-on handler once per event', async () => {
		await setupPath(
			'<section data-wp-on--click="actions.click"><ul data-testid="list"></ul></section>'
		);
		renderHTML( '[data-testid="list"]', '<li data-testid="item">a</li>' );
		await flush();

		document
			.querySelector< HTMLElement >( '[data-testid="item"]' )!
			.click();
		expect( pathState.clicks ).toBe( 1 );
	} );

	it( 'keeps applying an ancestor data-wp-style after a splice', async () => {
		await setupPath(
			'<section data-testid="box" data-wp-style--color="state.color"><ul data-testid="list"></ul></section>'
		);
		const box = document.querySelector< HTMLElement >(
			'[data-testid="box"]'
		)!;
		renderHTML( '[data-testid="list"]', '<li>a</li>' );
		await flush();

		pathState.color = 'blue';
		await flush();
		expect( box ).toHaveStyle( { color: 'rgb(0, 0, 255)' } );
	} );
} );
