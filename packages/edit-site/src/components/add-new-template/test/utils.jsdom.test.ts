import { describe, expect, it } from 'vitest';
import { hasPositiveSearchTerm } from '../utils';

describe( 'hasPositiveSearchTerm', () => {
	it.each( [
		[ undefined, false ],
		[ '', false ],
		[ '   ', false ],
		[ '0', false ],
		[ '-foo', false ],
		[ '"-foo"', false ],
		[ '-foo -bar', false ],
		[ '-foo a', false ],
		[ '-', false ],
		[ '- a', false ],
		[ '-draft\u00a0release', false ],
		[ '-draft %20', false ],
		[ '-draft %%2020', false ],
		[ '%20', false ],
		[ '-draft <b></b>', false ],
		[ '-draft,release', true ],
		[ '-draft+release', true ],
		[ '-draft\trelease', true ],
		[ '-draft release', true ],
		[ 'a < b', true ],
		[ 'foo -bar', true ],
		[ 'a', true ],
		[ 'page', true ],
	] )( 'for %j returns %s', ( search, expected ) => {
		expect( hasPositiveSearchTerm( search ) ).toBe( expected );
	} );
} );
