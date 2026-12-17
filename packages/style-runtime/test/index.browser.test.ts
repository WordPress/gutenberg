import { afterEach, describe, expect, it } from 'vitest';
import { registerDocument, registerStyle } from '../src';

type GlobalScopeWithStyleRuntime = typeof globalThis & {
	__wpStyleRuntime?: unknown;
};

function createShadowRoot() {
	const host = document.createElement( 'div' );
	document.body.append( host );
	const root = host.attachShadow( { mode: 'open' } );
	const element = document.createElement( 'div' );
	element.className = 'test-class';
	root.append( element );
	return { root, element };
}

describe( 'style runtime in shadow roots', () => {
	afterEach( () => {
		delete ( globalThis as GlobalScopeWithStyleRuntime ).__wpStyleRuntime;
		document.body.innerHTML = '';
	} );

	it( 'styles shadow roots with past and future styles', () => {
		registerStyle( 'past', '.test-class{color:rgb(1, 2, 3);}' );
		const { root, element } = createShadowRoot();
		const unregister = registerDocument( root );
		registerStyle( 'future', '.test-class{top:4px;}' );

		const { color, top } = window.getComputedStyle( element );
		expect( { color, top } ).toEqual( {
			color: 'rgb(1, 2, 3)',
			top: '4px',
		} );

		unregister();
		registerStyle( 'unregistered', '.test-class{top:5px;}' );
		expect( window.getComputedStyle( element ).top ).toBe( '4px' );
	} );

	it( 'shares one style sheet between shadow roots', () => {
		registerStyle( 'shared', '.test-class{color:rgb(1, 2, 3);}' );
		const first = createShadowRoot().root;
		const second = createShadowRoot().root;
		registerDocument( first );
		registerDocument( first );
		registerDocument( second );

		expect( first.adoptedStyleSheets ).toHaveLength( 1 );
		expect( second.adoptedStyleSheets[ 0 ] ).toBe(
			first.adoptedStyleSheets[ 0 ]
		);
	} );
} );
