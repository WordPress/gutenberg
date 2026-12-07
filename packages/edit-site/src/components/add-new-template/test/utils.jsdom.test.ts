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
		[ '-draft,release', true ],
		[ '-draft+release', true ],
		[ 'foo -bar', true ],
		[ 'a', true ],
		[ 'page', true ],
	] )( 'for %j returns %s', ( search, expected ) => {
		expect( hasPositiveSearchTerm( search ) ).toBe( expected );
	} );
} );
