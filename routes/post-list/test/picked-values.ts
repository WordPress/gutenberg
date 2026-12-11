import { describe, expect, it } from 'vitest';
import {
	getEditsFromPickedValues,
	withPickedValue,
	type PickedValues,
} from '../picked-values';

/*
 * Mimics the post fields (packages/core-fields/src/post_type_supports): the
 * status drops the date of a scheduled post, and the date has no side effects.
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
const dateField = {
	id: 'date',
	setValue: ( { value }: { item: any; value: any } ) => ( {
		date: value ?? null,
	} ),
};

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
				setValue: ( { value }: { item: any; value: any } ) => ( {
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

describe( 'getEditsFromPickedValues', () => {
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
		expect(
			getEditsFromPickedValues( new Map(), { status: 'draft' } )
		).toEqual( {} );
	} );

	it( 'computes the edits of a pick against each post', () => {
		const pickedValues = pick( [ statusField, 'draft' ] );

		expect(
			getEditsFromPickedValues( pickedValues, { status: 'future' } )
		).toEqual( { status: 'draft', date: null } );
		expect(
			getEditsFromPickedValues( pickedValues, { status: 'publish' } )
		).toEqual( { status: 'draft' } );
	} );

	it( 'lets a later pick override the edits of an earlier one', () => {
		const pickedValues = pick(
			[ statusField, 'draft' ],
			[ dateField, '2030-05-01T09:30:00' ]
		);

		expect(
			getEditsFromPickedValues( pickedValues, { status: 'future' } )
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
			getEditsFromPickedValues( pickedValues, { status: 'publish' } )
		).toEqual( { status: 'private', date: '2030-05-01T09:30:00' } );
	} );
} );

/*
 * A bulk edit should save to each post what editing that post alone would.
 * Editing a post alone is DataForm on that post: each pick runs the field's
 * `setValue` against the post plus the edits so far, and merges the result.
 */
describe( 'a bulk edit compared to editing each post alone', () => {
	const fields: Record< string, any > = {
		status: statusField,
		date: dateField,
	};
	type Pick = [ 'status' | 'date', string ];

	const editAlone = ( post: Record< string, any >, picks: Pick[] ) => {
		let edits: Record< string, any > = {};
		for ( const [ id, value ] of picks ) {
			edits = {
				...edits,
				...fields[ id ].setValue( {
					item: { ...post, ...edits },
					value,
				} ),
			};
		}
		return edits;
	};

	// A bulk edit's form has no post: it shows the edits so far, and nothing else.
	const editInBulk = ( post: Record< string, any >, picks: Pick[] ) => {
		const pickedValues: PickedValues = new Map();
		let formEdits: Record< string, any > = {};
		for ( const [ id, value ] of picks ) {
			formEdits = {
				...formEdits,
				...withPickedValue( fields[ id ], pickedValues ).setValue( {
					item: formEdits,
					value,
				} ),
			};
		}
		return getEditsFromPickedValues( pickedValues, post );
	};

	const scheduled = { status: 'future', date: '2099-01-01T10:00:00' };
	const picked = '2030-05-01T09:30:00';

	it.each( [
		[ 'a status', [ [ 'status', 'draft' ] ] ],
		[
			'a status, then a date',
			[
				[ 'status', 'draft' ],
				[ 'date', picked ],
			],
		],
		[
			'a date, then a status',
			[
				[ 'date', picked ],
				[ 'status', 'draft' ],
			],
		],
	] as Array< [ string, Pick[] ] > )(
		'saves the same as editing alone after picking %s',
		( _name, picks ) => {
			expect( editInBulk( scheduled, picks ) ).toEqual(
				editAlone( scheduled, picks )
			);
		}
	);

	// Known bug: the queue keeps one pick per field, so the first status is
	// lost and the last one replays against the original, scheduled, post. It
	// drops the date that editing alone keeps.
	it( 'saves the same as editing alone after picking a status, a date, then another status', () => {
		const picks: Pick[] = [
			[ 'status', 'draft' ],
			[ 'date', picked ],
			[ 'status', 'private' ],
		];

		// Alone: the draft status has dropped the scheduled date and the date
		// picked after it is kept, because the post isn't scheduled any more
		// when the private status is picked.
		expect( editAlone( scheduled, picks ) ).toEqual( {
			status: 'private',
			date: picked,
		} );
		expect( editInBulk( scheduled, picks ) ).toEqual(
			editAlone( scheduled, picks )
		);
	} );
} );
