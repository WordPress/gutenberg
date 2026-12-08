import { beforeEach, expect, it, vi } from 'vitest';
import { store } from '@wordpress/interactivity';
import { actions } from '../index';
import { renderHTML } from '../../../interactivity/src/render';
import { hydrateRegions } from '../../../interactivity/src/hydration';
import { nextFrames, pageHtml, quiet } from './fixtures/helpers';

await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

beforeEach( () => {
	vi.stubGlobal( 'SCRIPT_DEBUG', false );
	document.body.innerHTML = '';
} );

it.each( [ false, true ] )(
	'rejects replacing a navigated router region without changing it (nested: %s)',
	async ( nested ) => {
		const namespace = `test/render-html-region-${ nested }`;
		const id = `render-html-region-${ nested }`;
		store( namespace, {} );
		const region = ( text: string ) =>
			`<section id="region" data-wp-key="region" data-wp-interactive="${ namespace }" data-wp-router-region="${ id }"><p>${ text }</p></section>`;
		document.body.innerHTML = nested
			? `<main data-wp-interactive="${ namespace }">${ region( 'initial' ) }</main>`
			: region( 'initial' );
		await hydrateRegions();
		await actions.navigate( `/region-replacement-${ nested }`, {
			...quiet,
			html: pageHtml( region( 'destination' ) ),
		} );
		await nextFrames();
		const target = document.querySelector( '#region' )!;
		expect(
			renderHTML( target, region( 'replacement' ), { mode: 'replace' } )
		).toBe( false );
		expect( document.querySelector( '#region' ) ).toBe( target );
		expect( target ).toHaveTextContent( 'destination' );
		expect(
			renderHTML( target, '<p>updated contents</p>', { mode: 'inner' } )
		).toBe( true );
		expect( target ).toHaveTextContent( 'updated contents' );
	}
);

it.each( [
	[ 'inner', 1 ],
	[ 'replace', 1 ],
	[ 'inner', 2 ],
	[ 'replace', 2 ],
] as const )(
	'rejects %s on a plain parent containing %s attached regions without disturbing listeners or navigation',
	async ( mode, count ) => {
		const namespace = `test/attached-parent-${ mode }-${ count }`;
		const event = `attached-parent-${ mode }-${ count }`;
		let events = 0;
		store( namespace, {
			callbacks: {
				onEvent: () => {
					events += 1;
				},
			},
		} );
		document.body.innerHTML = `<main id="host"><aside data-wp-interactive="${ namespace }" data-wp-on-window--${ event }="callbacks.onEvent">ordinary island</aside></main>`;
		await hydrateRegions();
		const regions = ( text: string ) =>
			Array.from(
				{ length: count },
				( _, index ) =>
					`<section id="attached-${ index }" data-wp-interactive="${ namespace }" data-wp-router-region='{ "id": "${ namespace }-${ index }", "attachTo": "#host" }' data-wp-on-window--${ event }="callbacks.onEvent">${ text }</section>`
			).join( '' );
		await actions.navigate( `/attached-parent-${ mode }-${ count }`, {
			...quiet,
			html: pageHtml( regions( 'before' ) ),
		} );
		await nextFrames();
		const host = document.querySelector( '#host' )!;
		const before = Array.from( host.children );
		window.dispatchEvent( new Event( event ) );
		expect( events ).toBe( count + 1 );
		expect(
			renderHTML(
				host,
				`<section data-wp-interactive="${ namespace }">replacement</section>`,
				{ mode }
			)
		).toBe( false );
		expect( document.querySelector( '#host' ) ).toBe( host );
		expect( Array.from( host.children ) ).toEqual( before );
		await actions.navigate( `/attached-parent-next-${ mode }-${ count }`, {
			...quiet,
			html: pageHtml( regions( 'after' ) ),
		} );
		await nextFrames();
		for ( let index = 0; index < count; index += 1 ) {
			expect(
				host.querySelector( `#attached-${ index }` )
			).toHaveTextContent( 'after' );
		}
		window.dispatchEvent( new Event( event ) );
		expect( events ).toBe( 2 * ( count + 1 ) );
	}
);

it( 'does not hydrate a region added later to an existing attachTo renderer', async () => {
	const namespace = 'test/render-html-late-attach';
	let inits = 0;
	store( namespace, {
		callbacks: {
			initB() {
				inits += 1;
			},
		},
	} );
	document.body.innerHTML = '<main id="host"></main>';
	await hydrateRegions();

	const attachedA = `<section id="attached-a" data-wp-interactive="${ namespace }" data-wp-router-region='{ "id": "${ namespace }-a", "attachTo": "#host" }'>A</section>`;
	const attachedB = `<section id="attached-b" data-wp-interactive="${ namespace }" data-wp-router-region='{ "id": "${ namespace }-b", "attachTo": "#host" }' data-wp-context='{ "count": 7 }'><span data-wp-init="callbacks.initB"></span><ul id="b-list"><li data-wp-text="context.count">7</li></ul></section>`;

	await actions.navigate( '/late-attach-first', {
		...quiet,
		html: pageHtml( attachedA ),
	} );
	await nextFrames();
	expect( document.querySelector( '#attached-a' ) ).not.toBeNull();
	expect( inits ).toBe( 0 );

	await actions.navigate( '/late-attach-second', {
		...quiet,
		html: pageHtml( attachedA + attachedB ),
	} );
	await nextFrames();
	const list = document.querySelector( '#b-list' )!;
	expect( list ).toHaveTextContent( '7' );
	expect( inits ).toBe( 1 );

	expect( renderHTML( list, '<li>x</li>' ) ).toBe( true );
	await nextFrames();
	expect( list.children ).toHaveLength( 2 );
	expect( list.firstElementChild ).toHaveTextContent( '7' );
	expect( inits ).toBe( 1 );
} );
