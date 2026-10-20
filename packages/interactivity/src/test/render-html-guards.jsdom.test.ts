import { beforeEach, expect, it, vi } from 'vitest';
import '../directives';
import { renderHTML } from '../render';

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
