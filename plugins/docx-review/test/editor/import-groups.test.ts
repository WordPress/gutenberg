import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupImport } from '../../src/editor/import-groups.ts';
import type { Loss } from '../../src/core/types.ts';

const loss = ( code: string, severity: Loss[ 'severity' ] ): Loss => ( {
	severity,
	code,
	message: `About ${ code }.`,
	count: 1,
} );
const review = loss( 'cell-lines', 'preserved' );
const kept = loss( 'page-header', 'preserved' );
const lost = loss( 'image-missing', 'lost' );
const unknown = loss( 'made-up-tomorrow', 'lost' );
const all = [ review, kept, lost, unknown ];

test( 'suggestions that belong together are not called hidden', () => {
	assert.deepEqual( groupImport( all, true ), {
		unsafe: [],
		review: [ review ],
		lost: [ lost, unknown ],
		kept: [ kept ],
	} );
} );

test( 'without the original, what is not shown is lost', () => {
	assert.deepEqual( groupImport( all, false ), {
		unsafe: [],
		review: [ review ],
		lost: [ kept, lost, unknown ],
		kept: [],
	} );
} );

test( 'what Word loads from elsewhere stands out, also without the original', () => {
	const external = loss( 'external-content', 'preserved' );
	for ( const hasSource of [ true, false ] ) {
		const groups = groupImport( [ external, ...all, external ], hasSource );
		assert.deepEqual( groups.unsafe, [ external, external ] );
		assert.equal(
			groups.review.length + groups.lost.length + groups.kept.length,
			4
		);
	}
} );
