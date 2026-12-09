/**
 * Operations at an island root: the outermost `data-wp-interactive` element,
 * which one renderer drives. No renderer drives more than one island root.
 *
 * - `replace` with exactly one island element, ignoring whitespace-only text
 *   and comments, diffs through that island's renderer.
 * - `before`, `after` and any other `replace` are rejected before rendering:
 *   they would leave one renderer driving several roots, or markup outside
 *   every island. Target the island's parent instead.
 * - `replace` is also rejected at a root whose renderer drives other roots
 *   too, as the router's attached regions do. Rendering inside such a root
 *   still works.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { hydrate } from 'preact';
import { store } from '../store';
import { getContext } from '../scopes';
import '../directives'; // Registers all the core directives.
import { renderHTML } from '../render';
import {
	disposeRegions,
	getRegionRootFragment,
	hydrateRegions,
	initialVdom,
} from '../hydration';
import { toVdom } from '../vdom';

const NS = 'test/island-root-operations';
let inits = 0;

store( NS, {
	actions: {
		increment() {
			getContext< { count: number } >().count += 1;
		},
	},
	callbacks: {
		init() {
			inits += 1;
		},
	},
} );

// Drains preact's effect queue reliably: a macrotask plus two frames.
const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

// An island with its own counter in client context, counted on init.
const island = ( id: string, attributes = '' ) =>
	`<section id="${ id }" data-wp-interactive="${ NS }" data-wp-context='{ "count": 0 }' data-wp-init="callbacks.init" ${ attributes }><button data-wp-on--click="actions.increment" data-wp-text="context.count">0</button></section>`;

const click = ( id: string ) => {
	document.querySelector< HTMLButtonElement >( `#${ id } button` )!.click();
};

const count = ( id: string ) =>
	document.querySelector( `#${ id } button` )?.textContent;

const host = () => document.querySelector( '#host' )!;

/* eslint-disable @wordpress/wp-global-usage */
const setScriptDebug = ( value: boolean ) => {
	( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = value;
};
/* eslint-enable @wordpress/wp-global-usage */

// Every test starts from a hydrated keyed island whose counter reads 1.
beforeEach( async () => {
	setScriptDebug( false );
	inits = 0;
	document.body.innerHTML = `<main id="host">${ island(
		'root',
		'data-wp-key="root"'
	) }</main>`;
	await hydrateRegions();
	await flush();
	click( 'root' );
	await flush();
} );

describe( 'replace at an island root with one island', () => {
	it.each( [
		[ 'no trailing node', '' ],
		[ 'a trailing newline', '\n' ],
		[ 'a trailing comment', '<!-- end -->\n' ],
	] )(
		'keeps the keyed island element, client context and initialization with %s',
		async ( _, trailing ) => {
			const before = document.querySelector( '#root' );

			expect(
				renderHTML(
					'#root',
					island( 'root', 'data-wp-key="root"' ) + trailing,
					{ mode: 'replace' }
				)
			).toBe( true );
			await flush();

			expect( document.querySelector( '#root' ) ).toBe( before );
			expect( count( 'root' ) ).toBe( '1' );
			expect( inits ).toBe( 1 );
		}
	);

	it( 'mounts a replacement whose key does not match', async () => {
		const before = document.querySelector( '#root' );

		expect(
			renderHTML( '#root', island( 'root', 'data-wp-key="other"' ), {
				mode: 'replace',
			} )
		).toBe( true );
		await flush();

		expect( document.querySelector( '#root' ) ).not.toBe( before );
		expect( count( 'root' ) ).toBe( '0' );
		expect( inits ).toBe( 2 );
	} );

	it( 'replaces two hydrated sibling island roots one after the other', async () => {
		document.body.innerHTML = `<main id="host">${ island(
			'a',
			'data-wp-key="a"'
		) }${ island( 'b', 'data-wp-key="b"' ) }</main>`;
		await hydrateRegions();
		await flush();

		expect(
			renderHTML( '#b', island( 'b2', 'data-wp-key="b2"' ), {
				mode: 'replace',
			} )
		).toBe( true );
		await flush();

		expect(
			renderHTML( '#a', island( 'a2', 'data-wp-key="a2"' ), {
				mode: 'replace',
			} )
		).toBe( true );
		await flush();

		expect( host().querySelector( '#a' ) ).toBeNull();
		expect( host().querySelector( '#b' ) ).toBeNull();
		expect( host().querySelector( '#a2' ) ).not.toBeNull();
		expect( host().querySelector( '#b2' ) ).not.toBeNull();
		expect(
			Array.from( host().children ).map( ( element ) => element.id )
		).toEqual( [ 'a2', 'b2' ] );

		click( 'a2' );
		await flush();
		expect( count( 'a2' ) ).toBe( '1' );
	} );
} );

describe( 'rejected island root operations', () => {
	it.each( [
		[ 'before', 'an island', island( 'inserted' ) ],
		[ 'after', 'an island', island( 'inserted' ) ],
		[ 'before', 'plain markup', '<hr id="rule">' ],
		[ 'after', 'plain markup', '<hr id="rule">' ],
		[ 'before', 'empty markup', '' ],
		[ 'after', 'empty markup', '' ],
		[ 'replace', 'two islands', island( 'first' ) + island( 'second' ) ],
		[
			'replace',
			'a wrapped island',
			`<div>${ island( 'wrapped' ) }</div>`,
		],
		[ 'replace', 'plain markup', '<p id="plain">plain</p>' ],
		[
			'replace',
			'an island and an element',
			island( 'kept' ) + '<p>text</p>',
		],
	] as const )(
		'%s with %s returns false and leaves the island untouched',
		async ( mode, _, html ) => {
			const before = host().innerHTML;

			expect( renderHTML( '#root', html, { mode } ) ).toBe( false );
			await flush();

			expect( host().innerHTML ).toBe( before );
			expect( count( 'root' ) ).toBe( '1' );
			expect( inits ).toBe( 1 );
		}
	);

	it( 'names the remedy in the warning', async () => {
		setScriptDebug( true );

		renderHTML( '#root', island( 'first' ) + island( 'second' ), {
			mode: 'replace',
		} );

		expect( console ).toHaveWarnedWith(
			expect.stringContaining( 'parent' )
		);
		setScriptDebug( false );
	} );

	it( 'accepts the same markup at the island parent', async () => {
		expect(
			renderHTML( '#host', island( 'first' ) + island( 'second' ), {
				mode: 'append',
			} )
		).toBe( true );
		await flush();
		await hydrateRegions();
		await flush();

		click( 'first' );
		await flush();
		expect( count( 'first' ) ).toBe( '1' );
		expect( count( 'second' ) ).toBe( '0' );
		expect( count( 'root' ) ).toBe( '1' );
	} );
} );

// The router renders the regions it attaches to one parent through one shared
// renderer, so each of those roots shares that renderer with its neighbors.
describe( 'island roots that share a renderer', () => {
	beforeEach( async () => {
		document.body.innerHTML = `<main id="host">${ island(
			'first',
			'data-wp-key="first"'
		) }${ island( 'second', 'data-wp-key="second"' ) }</main>`;
		const first = document.querySelector( '#first' )!;
		const second = document.querySelector( '#second' )!;
		hydrate(
			[ toVdom( first ), toVdom( second ) ],
			getRegionRootFragment( [ first, second ] )
		);
		await flush();
		click( 'second' );
		await flush();
	} );

	it( 'keeps a neighboring root alive when only one alias is disposed', async () => {
		const before = inits;
		const beforeCount = Number( count( 'second' ) );
		const first = document.querySelector( '#first' )!;
		const neighbor = document.querySelector( '#second' )!;
		const slot = document.createElement( 'div' );
		first.before( slot );
		slot.appendChild( first );
		initialVdom.set( neighbor, null );
		disposeRegions( slot );
		await flush();

		// The outside alias keeps its renderer, registration and listener.
		click( 'second' );
		await flush();
		expect( Number( count( 'second' ) ) ).toBe( beforeCount + 1 );
		expect( inits ).toBe( before );
		expect( initialVdom.has( neighbor ) ).toBe( true );
		expect( document.querySelector( '#second' ) ).not.toBeNull();
	} );

	it( 'rejects a no-island inner replacement that would detach only one shared root', async () => {
		const before = inits;
		const first = document.querySelector( '#first' )!;
		const slot = document.createElement( 'div' );
		first.before( slot );
		slot.appendChild( first );
		click( 'first' );
		await flush();
		expect( count( 'first' ) ).toBe( '1' );

		expect(
			renderHTML(
				slot,
				island( 'replacement', 'data-wp-key="replacement"' ),
				{ mode: 'inner' }
			)
		).toBe( false );
		await flush();

		expect( slot.contains( first ) ).toBe( true );
		expect( document.querySelector( '#replacement' ) ).toBeNull();
		expect( inits ).toBe( before );

		click( 'first' );
		click( 'second' );
		await flush();
		expect( count( 'first' ) ).toBe( '2' );
		expect( count( 'second' ) ).toBe( '2' );
	} );

	it.each( [
		[ 'first', 'a matching' ],
		[ 'first', 'a different' ],
		[ 'second', 'a matching' ],
		[ 'second', 'a different' ],
	] )(
		'rejects replacing the %s root with %s key and leaves both roots untouched',
		async ( target, keyKind ) => {
			const before = host().innerHTML;
			const key = keyKind === 'a matching' ? target : 'other';

			expect(
				renderHTML(
					`#${ target }`,
					island( target, `data-wp-key="${ key }"` ),
					{ mode: 'replace' }
				)
			).toBe( false );
			await flush();

			expect( host().innerHTML ).toBe( before );
			expect( count( 'second' ) ).toBe( '1' );
		}
	);

	it( 'names the remedy in the warning', () => {
		setScriptDebug( true );

		renderHTML( '#first', island( 'first', 'data-wp-key="first"' ), {
			mode: 'replace',
		} );

		expect( console ).toHaveWarnedWith(
			expect.stringContaining( 'parent' )
		);
		setScriptDebug( false );
	} );

	it.each( [ 'first', 'second' ] )(
		'still renders inside the %s root without disturbing its neighbor',
		async ( target ) => {
			const before = host().innerHTML;

			expect(
				renderHTML( `#${ target }`, '<span id="inside">inside</span>', {
					mode: 'append',
				} )
			).toBe( true );
			await flush();

			expect(
				document.querySelector( `#${ target } > #inside` )
			).toHaveTextContent( 'inside' );
			expect(
				host().innerHTML.replace(
					/<span id="inside">inside<\/span>/,
					''
				)
			).toBe( before );
			expect( count( 'second' ) ).toBe( '1' );
		}
	);
} );
