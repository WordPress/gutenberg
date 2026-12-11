import { describe, expect, it } from 'vitest';
import {
	replayPickedValues,
	withPickedValue,
	type PickedValues,
} from '../picked-values';

/*
 * Mimics the post fields: the status drops the date of a scheduled post, and
 * the date has no side effects.
 */
const statusField = {
	id: 'status',
	setValue: ( { item, value }: { item: any; value: any } ) => ( {
		status: value,
		...( item.status === 'future' && value !== 'future'
			? { date: null }
			: {} ),
	} ),
};
const dateField = { id: 'date' };

describe( 'withPickedValue', () => {
	it( 'returns what the field `setValue` returns', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue( statusField, pickedValues );

		expect(
			field.setValue( { item: { status: 'future' }, value: 'draft' } )
		).toEqual( { status: 'draft', date: null } );
	} );

	it( 'returns the default `setValue` result for a field without one', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue(
			{ id: 'meta.flag' } as { id: string; setValue?: any },
			pickedValues
		);

		expect( field.setValue( { item: {}, value: true } ) ).toEqual( {
			meta: { flag: true },
		} );
	} );

	it( 'records a pick', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue( statusField, pickedValues );

		field.setValue( { item: {}, value: 'draft' } );

		expect( [ ...pickedValues.keys() ] ).toEqual( [ 'status' ] );
		expect( pickedValues.get( 'status' )?.value ).toBe( 'draft' );
	} );

	it( 'moves a field picked again to the end of the queue', () => {
		const pickedValues: PickedValues = new Map();
		const status = withPickedValue( statusField, pickedValues );
		const date = withPickedValue( dateField, pickedValues );

		status.setValue( { item: {}, value: 'draft' } );
		date.setValue( { item: {}, value: '2030-05-01T09:30:00' } );
		status.setValue( { item: { status: 'draft' }, value: 'private' } );

		expect( [ ...pickedValues.keys() ] ).toEqual( [ 'date', 'status' ] );
		expect( pickedValues.get( 'status' )?.value ).toBe( 'private' );
	} );

	it( 'does not change the queue when the value picked is the one the item has', () => {
		const pickedValues: PickedValues = new Map();
		const status = withPickedValue( statusField, pickedValues );
		const date = withPickedValue( dateField, pickedValues );

		status.setValue( { item: {}, value: 'draft' } );
		date.setValue( { item: {}, value: '2030-05-01T09:30:00' } );
		const before = [ ...pickedValues.entries() ];

		// The item already has the status, as when the form re-validates.
		const result = status.setValue( {
			item: { status: 'draft' },
			value: 'draft',
		} );

		const after = [ ...pickedValues.entries() ];
		expect( after.map( ( [ id ] ) => id ) ).toEqual( [ 'status', 'date' ] );
		// The entries are the same objects, not re-created.
		after.forEach( ( [ , entry ], index ) =>
			expect( entry ).toBe( before[ index ][ 1 ] )
		);
		// The form still gets the field's edits.
		expect( result ).toEqual( { status: 'draft' } );
	} );

	it( 'does not record a call that passes the value an unset field has', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue( statusField, pickedValues );

		field.setValue( { item: {}, value: undefined } );

		expect( pickedValues.size ).toBe( 0 );
	} );

	it( 'does not record a call that passes the value of a dotted id the item has', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue(
			{ id: 'meta.flag' } as { id: string; setValue?: any },
			pickedValues
		);

		field.setValue( { item: { meta: { flag: true } }, value: true } );
		field.setValue( { item: {}, value: undefined } );
		field.setValue( { item: { meta: null }, value: undefined } );

		expect( pickedValues.size ).toBe( 0 );
	} );

	it( 'uses the `getValue` of the field to tell a pick from a no-op', () => {
		const pickedValues: PickedValues = new Map();
		const field = withPickedValue(
			{
				id: 'comments',
				getValue: ( { item }: { item: any } ) => item.comment_status,
				setValue: ( { value }: { value: any } ) => ( {
					comment_status: value,
				} ),
			},
			pickedValues
		);

		field.setValue( { item: { comment_status: 'open' }, value: 'open' } );
		expect( pickedValues.size ).toBe( 0 );

		field.setValue( { item: { comment_status: 'open' }, value: 'closed' } );
		expect( pickedValues.get( 'comments' )?.value ).toBe( 'closed' );
	} );
} );

describe( 'replayPickedValues', () => {
	const pick = ( ...fields: Array< [ any, unknown ] > ) => {
		const pickedValues: PickedValues = new Map();
		fields.forEach( ( [ field, value ] ) =>
			withPickedValue( field, pickedValues ).setValue( {
				item: {},
				value,
			} )
		);
		return pickedValues;
	};

	it( 'returns no edits when nothing was picked', () => {
		expect( replayPickedValues( new Map(), { status: 'draft' } ) ).toEqual(
			{}
		);
	} );

	it( 'computes the edits of a pick against each post', () => {
		const pickedValues = pick( [ statusField, 'draft' ] );

		expect(
			replayPickedValues( pickedValues, { status: 'future' } )
		).toEqual( { status: 'draft', date: null } );
		expect(
			replayPickedValues( pickedValues, { status: 'publish' } )
		).toEqual( { status: 'draft' } );
	} );

	it( 'lets a later pick override the edits of an earlier one', () => {
		const pickedValues = pick(
			[ statusField, 'draft' ],
			[ dateField, '2030-05-01T09:30:00' ]
		);

		expect(
			replayPickedValues( pickedValues, { status: 'future' } )
		).toEqual( { status: 'draft', date: '2030-05-01T09:30:00' } );
	} );

	it( 'replays a field picked again after the others', () => {
		const pickedValues = pick(
			[ statusField, 'draft' ],
			[ dateField, '2030-05-01T09:30:00' ],
			[ statusField, 'private' ]
		);

		expect( [ ...pickedValues.keys() ] ).toEqual( [ 'date', 'status' ] );
		expect(
			replayPickedValues( pickedValues, { status: 'publish' } )
		).toEqual( { status: 'private', date: '2030-05-01T09:30:00' } );
	} );
} );
