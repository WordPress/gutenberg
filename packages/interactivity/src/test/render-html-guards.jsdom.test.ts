import { beforeEach, expect, it, vi } from 'vitest';
import '../directives';
import { renderHTML } from '../render';
import { hydrateRegions } from '../hydration';
import { store } from '../store';

beforeEach( () => {
	vi.stubGlobal( 'SCRIPT_DEBUG', false );
	document.body.innerHTML = '';
} );

it.each( [ 'outer', '', 'toString', '__proto__', null, 1 ] )(
	'rejects unsupported mode %s without replacing the island',
	( mode ) => {
		document.body.innerHTML =
			'<section id="root" data-wp-interactive="test/render-html-guards">keep</section>';
		const root = document.querySelector( '#root' )!;
		// @ts-expect-error JavaScript callers can supply modes outside the TypeScript union.
		const accepted = renderHTML( root, '<p>replacement</p>', { mode } );
		expect( accepted ).toBe( false );
		expect( document.querySelector( '#root' ) ).toBe( root );
		expect( root ).toHaveTextContent( 'keep' );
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
