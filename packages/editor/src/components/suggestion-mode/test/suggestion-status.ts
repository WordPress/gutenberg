import { describe, expect, it } from 'vitest';
import {
	getDecision,
	getProvisionalStatus,
	isFinalStatus,
	isPendingStatus,
	isProvisionalStatus,
} from '../suggestion-status';

describe( 'status predicates', () => {
	it.each( [
		[ 'pending', true, false, false, null ],
		[ 'applied-unsaved', false, true, false, 'applied' ],
		[ 'rejected-unsaved', false, true, false, 'rejected' ],
		[ 'applied', false, false, true, 'applied' ],
		[ 'rejected', false, false, true, 'rejected' ],
		[ 'outdated', false, false, true, null ],
	] as const )(
		'%s: pending %s, provisional %s, final %s, decision %s',
		( status, pending, provisional, final, decision ) => {
			expect( isPendingStatus( status ) ).toBe( pending );
			expect( isProvisionalStatus( status ) ).toBe( provisional );
			expect( isFinalStatus( status ) ).toBe( final );
			expect( getDecision( status ) ).toBe( decision );
		}
	);

	it( 'maps a decision to the status a client writes', () => {
		expect( getProvisionalStatus( 'applied' ) ).toBe( 'applied-unsaved' );
		expect( getProvisionalStatus( 'rejected' ) ).toBe( 'rejected-unsaved' );
	} );
} );
