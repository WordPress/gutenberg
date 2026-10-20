import { expect, it } from 'vitest';
import { createRootFragment } from '../utils';

it( 'returns DOM results from the root fragment adapter methods', () => {
	const parent = document.createElement( 'div' );
	const original = document.createElement( 'span' );
	parent.appendChild( original );
	const fragment = createRootFragment( parent, original ) as any;

	const appended = document.createElement( 'b' );
	expect( fragment.appendChild( appended ) ).toBe( appended );

	const inserted = document.createElement( 'i' );
	expect( fragment.insertBefore( inserted, original ) ).toBe( inserted );

	expect( fragment.contains( original ) ).toBe( true );
	expect( fragment.removeChild( inserted ) ).toBe( inserted );
} );
