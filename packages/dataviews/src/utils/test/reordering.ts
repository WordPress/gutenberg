import { describe, expect, it } from 'vitest';
import normalizeFields from '../../field-types';
import {
	getMovePosition,
	getSortedManualField,
	isCompleteListVisible,
	isManualSortField,
	isViewReorderable,
} from '../reordering';

describe( 'isManualSortField', () => {
	it( 'should return true when the field declares manual sorting', () => {
		const [ field ] = normalizeFields( [
			{
				id: 'order',
				label: 'Order',
				type: 'integer',
				enableSorting: 'manual' as const,
			},
		] );
		expect( isManualSortField( field ) ).toBe( true );
	} );

	it( 'should return false for algorithmic fields', () => {
		const [ field ] = normalizeFields( [
			{ id: 'order', label: 'Order', type: 'integer' },
		] );
		expect( isManualSortField( field ) ).toBe( false );
	} );

	it( 'should return false for an undefined field', () => {
		expect( isManualSortField( undefined ) ).toBe( false );
	} );
} );

describe( 'getSortedManualField', () => {
	const fields = normalizeFields( [
		{
			id: 'order',
			label: 'Order',
			type: 'integer',
			enableSorting: 'manual' as const,
		},
		{ id: 'title', label: 'Title', type: 'text' },
	] );

	it( 'should return the manual field when the view sorts by it', () => {
		expect(
			getSortedManualField( fields, {
				type: 'table',
				sort: { field: 'order', direction: 'asc' },
			} )
		).toBe( fields[ 0 ] );
	} );

	it( 'should return undefined when the view sorts by an algorithmic field', () => {
		expect(
			getSortedManualField( fields, {
				type: 'table',
				sort: { field: 'title', direction: 'asc' },
			} )
		).toBeUndefined();
	} );

	it( 'should return undefined when the view has no sort', () => {
		expect(
			getSortedManualField( fields, { type: 'table' } )
		).toBeUndefined();
	} );
} );

describe( 'isCompleteListVisible', () => {
	it( 'should return true when the rendered items are the complete dataset in a single page', () => {
		expect(
			isCompleteListVisible( [ 'a', 'b' ], {
				totalItems: 2,
				totalPages: 1,
			} )
		).toBe( true );
	} );

	it( 'should return false when the data is paginated', () => {
		expect(
			isCompleteListVisible( [ 'a', 'b' ], {
				totalItems: 5,
				totalPages: 3,
			} )
		).toBe( false );
	} );

	it( 'should return false when search or filters hide items', () => {
		expect(
			isCompleteListVisible( [ 'a' ], { totalItems: 3, totalPages: 1 } )
		).toBe( false );
	} );

	it( 'should return false for an empty list', () => {
		expect(
			isCompleteListVisible( [], { totalItems: 0, totalPages: 1 } )
		).toBe( false );
	} );

	it( 'should tolerate a missing total page count', () => {
		expect( isCompleteListVisible( [ 'a' ], { totalItems: 1 } ) ).toBe(
			true
		);
	} );
} );

describe( 'isViewReorderable', () => {
	it( 'should allow a plain view', () => {
		expect( isViewReorderable( { type: 'table' } ) ).toBe( true );
	} );

	it( 'should disallow a view with search', () => {
		expect( isViewReorderable( { type: 'table', search: 'First' } ) ).toBe(
			false
		);
	} );

	it( 'should disallow a view with filters', () => {
		expect(
			isViewReorderable( {
				type: 'table',
				filters: [ { field: 'title', operator: 'is', value: 'a' } ],
			} )
		).toBe( false );
	} );

	it( 'should allow a view with an empty filters list', () => {
		expect( isViewReorderable( { type: 'table', filters: [] } ) ).toBe(
			true
		);
	} );

	it( 'should disallow a grouped view', () => {
		expect(
			isViewReorderable( {
				type: 'table',
				groupBy: { field: 'title', direction: 'asc' },
			} )
		).toBe( false );
	} );
} );

describe( 'getMovePosition', () => {
	it( 'should return before when dragging up', () => {
		expect( getMovePosition( 3, 1 ) ).toBe( 'before' );
	} );

	it( 'should return after when dragging down', () => {
		expect( getMovePosition( 0, 2 ) ).toBe( 'after' );
	} );
} );
