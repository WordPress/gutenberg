import { beforeEach, expect, it, vi } from 'vitest';
import '../directives';
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';
import { store } from '../store';

beforeEach( () => {
	vi.stubGlobal( 'SCRIPT_DEBUG', false );
	document.body.innerHTML = '';
} );

const flush = async () => {
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
	await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
};

it.each( [ 'outer', '', 'toString', '__proto__', null, 1 ] )(
	'rejects unsupported mode %s without replacing the island',
	( mode ) => {
		document.body.innerHTML =
			'<section id="root" data-wp-interactive="test/render-html-guards">keep</section>';
		const root = document.querySelector( '#root' )!;
		expect(
			// @ts-expect-error JavaScript callers can supply modes outside the TypeScript union.
			renderHTML( root, '<p>replacement</p>', { mode } )
		).toBe( false );
		expect( document.querySelector( '#root' ) ).toBe( root );
		expect( root ).toHaveTextContent( 'keep' );
	}
);

it.each( [ '', '\n' ] )(
	'rejects empty HTML %j without an island',
	( html ) => {
		document.body.innerHTML = '<div id="plain">keep</div>';
		expect( renderHTML( '#plain', html ) ).toBe( false );
		expect( document.querySelector( '#plain' ) ).toHaveTextContent(
			'keep'
		);
	}
);

it.each( [ 'append', 'prepend', 'inner' ] as const )(
	'rejects %s into text-owned content without discarding a reported successful write',
	async ( mode ) => {
		const namespace = `test/render-html-text-${ mode }`;
		store( namespace, { state: { label: 'owned' } } );
		document.body.innerHTML = `<section data-wp-interactive="${ namespace }"><div id="text" data-wp-text="state.label">owned</div></section>`;
		await hydrateRegions();
		const target = document.querySelector( '#text' )!;
		expect( renderHTML( target, '<b>new</b>', { mode } ) ).toBe( false );
		expect( target ).toHaveTextContent( 'owned' );
		expect( target.querySelector( 'b' ) ).toBeNull();
	}
);

it( 'does not hydrate an island when a raw-dom guard rejects the call', async () => {
	const namespace = 'test/render-html-unhydrated-guard';
	let inits = 0;
	store( namespace, {
		state: { label: 'owned' },
		callbacks: {
			initItem() {
				inits += 1;
			},
		},
	} );
	document.body.innerHTML = `<section data-wp-interactive="${ namespace }"><div id="text" data-wp-text="state.label">owned</div><span data-wp-init="callbacks.initItem"></span></section>`;
	expect( renderHTML( '#text', '<b>new</b>' ) ).toBe( false );
	await flush();
	expect( inits ).toBe( 0 );
} );

it.each( [
	'data-wp-each="state.items"',
	'data-wp-text--suffix="state.label"',
	'data-wp-text---id="state.label"',
] )( 'allows insertion below an ignored directive: %s', async ( attribute ) => {
	const namespace = `test/render-html-ignored-${ attribute.split( '=' )[ 0 ] }`;
	store( namespace, { state: { items: [], label: 'unused' } } );
	document.body.innerHTML = `<section data-wp-interactive="${ namespace }"><div ${ attribute }><div id="slot"></div></div></section>`;
	await hydrateRegions();
	expect( renderHTML( '#slot', '<b>new</b>' ) ).toBe( true );
	expect( document.querySelector( '#slot' ) ).toHaveTextContent( 'new' );
} );

it.each( [ 'data-wp-text="state.label"', 'data-wp-html="state.html"' ] )(
	'allows replacing the owner of %s itself',
	async ( attribute ) => {
		const namespace = `test/render-html-owner-${ attribute[ 9 ] }`;
		store( namespace, {
			state: { label: 'owned', html: null },
		} );
		document.body.innerHTML = `<section data-wp-interactive="${ namespace }"><div id="owner" ${ attribute }>owned</div></section>`;
		await hydrateRegions();
		expect(
			renderHTML( '#owner', '<p id="replacement">new</p>', {
				mode: 'replace',
			} )
		).toBe( true );
		expect( document.querySelector( '#owner' ) ).toBeNull();
		expect( document.querySelector( '#replacement' ) ).toHaveTextContent(
			'new'
		);
	}
);
