import { describe, expect, it, vi } from 'vitest';
import { getHorizontalRelativeGradientPosition } from '../utils';

describe( 'getHorizontalRelativeGradientPosition', () => {
	it.each( [
		{ case: 'a relative percentage', x: 0, mouseX: 500, expected: 50 },
		{
			case: 'a percentage relative to the container left edge',
			x: 50,
			mouseX: 550,
			expected: 50,
		},
		{ case: 'a whole percentage', x: 0, mouseX: 333, expected: 33 },
		{ case: '0 left of the container', x: 50, mouseX: 2, expected: 0 },
		{
			case: '100 right of the container',
			x: 50,
			mouseX: 1500,
			expected: 100,
		},
	] )( 'returns $case', ( { x, mouseX, expected } ) => {
		vi.spyOn(
			window.HTMLElement.prototype,
			'getBoundingClientRect'
		).mockImplementationOnce( () => ( { x, width: 1000 } ) as DOMRect );

		expect(
			getHorizontalRelativeGradientPosition(
				mouseX,
				document.createElement( 'div' )
			)
		).toBe( expected );
	} );

	it( 'returns undefined without a container', () => {
		expect(
			getHorizontalRelativeGradientPosition( 1500, null )
		).toBeUndefined();
	} );
} );
