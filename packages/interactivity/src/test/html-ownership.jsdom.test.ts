/**
 * `data-wp-html` child ownership: the vnode parser and the `renderHTML()`
 * guard must agree on whether an element's children belong to the
 * directive. Only an active default `data-wp-html` entry owns them; an entry
 * the directive ignores (a suffix, a unique ID, a malformed name) does not.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { store } from '../store';
import '../directives'; // Registers all the core directives.
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';
import { asDangerousHTML } from '../html';

const NS = 'test/html-ownership';

store( NS, {
	state: {
		text: 'owned text',
		get html() {
			return asDangerousHTML( '<i id="applied">applied</i>' );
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
beforeEach( () => {
	( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
} );
/* eslint-enable @wordpress/wp-global-usage */

const setup = async ( attributes: string ) => {
	document.body.innerHTML = `<div data-wp-interactive="${ NS }"><div id="owner" ${ attributes }><span id="ssr">ssr</span></div></div>`;
	await hydrateRegions();
	await flush();
	return document.querySelector( '#owner' )!;
};

// Appends to the owner, then inserts after its first child.
const writeToOwner = async ( owner: Element ) => {
	const child = owner.firstElementChild!;
	const results = {
		append: renderHTML( owner, '<b id="appended">new</b>', {
			mode: 'append',
		} ),
		inside: false,
	};
	await flush();
	results.inside = renderHTML( child, '<b id="inside">new</b>', {
		mode: 'after',
	} );
	await flush();
	return results;
};

describe( 'renderHTML and data-wp-html child ownership', () => {
	it.each( [
		'data-wp-html="state.html"',
		'data-wp-html="state.html" data-wp-html---a="state.html"',
	] )(
		'%s owns its children: append and a write inside are rejected',
		async ( attributes ) => {
			const owner = await setup( attributes );
			const contentBefore = owner.innerHTML;

			expect( await writeToOwner( owner ) ).toEqual( {
				append: false,
				inside: false,
			} );
			expect( owner.innerHTML ).toBe( contentBefore );
		}
	);

	it.each( [
		'data-wp-html---a="state.html"',
		'data-wp-html--suffix="state.html"',
		'data-wp-html----a="state.html"',
		'data-wp--html="state.html"',
	] )(
		'%s is ignored by the directive: append and a write inside render',
		async ( attributes ) => {
			const owner = await setup( attributes );

			expect( await writeToOwner( owner ) ).toEqual( {
				append: true,
				inside: true,
			} );
			expect( owner.querySelector( '#appended' ) ).not.toBeNull();
			expect( owner.querySelector( '#inside' ) ).not.toBeNull();
		}
	);
} );

describe( 'renderHTML and data-wp-text child ownership', () => {
	it.each( [ 'append', 'prepend', 'inner' ] as const )(
		'rejects %s into an element whose children data-wp-text owns',
		async ( mode ) => {
			const owner = await setup( 'data-wp-text="state.text"' );
			expect( owner.innerHTML ).toBe( 'owned text' );

			expect(
				renderHTML( owner, '<b id="written">new</b>', { mode } )
			).toBe( false );
			await flush();
			expect( owner.innerHTML ).toBe( 'owned text' );
		}
	);

	it( 'still inserts beside an element whose children data-wp-text owns', async () => {
		const owner = await setup( 'data-wp-text="state.text"' );

		expect(
			renderHTML( owner, '<b id="beside">new</b>', { mode: 'after' } )
		).toBe( true );
		await flush();
		expect( owner.nextElementSibling?.id ).toBe( 'beside' );
	} );
} );
