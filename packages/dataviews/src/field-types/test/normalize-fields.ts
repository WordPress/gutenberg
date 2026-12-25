import { describe, expect, it, vi } from 'vitest';
import normalizeFields from '../index';
import type { Field } from '../../types';

describe( 'normalizeFields: default getValue', () => {
	describe( 'getValue from ID', () => {
		it( 'user', () => {
			const item = { user: 'value' };
			const fields: Field< {} >[] = [
				{
					id: 'user',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].getValue( { item } );
			expect( result ).toBe( 'value' );
		} );

		it( 'user.name', () => {
			const item = { user: { name: 'value' } };
			const fields: Field< {} >[] = [
				{
					id: 'user.name',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].getValue( { item } );
			expect( result ).toBe( 'value' );
		} );

		it( 'user.name.first', () => {
			const item = { user: { name: { first: 'value' } } };
			const fields: Field< {} >[] = [
				{
					id: 'user.name.first',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].getValue( { item } );
			expect( result ).toBe( 'value' );
		} );
	} );
	describe( 'setValue from ID', () => {
		it( 'user', () => {
			const item = { user: 'value', email: 'user@example.com' };
			const fields: Field< {} >[] = [
				{
					id: 'user',
				},
				{
					id: 'email',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].setValue( {
				item,
				value: 'newValue',
			} );
			expect( result ).toEqual( { user: 'newValue' } );
		} );

		it( 'user.name', () => {
			const item = {
				user: { name: 'value', email: 'user@example.com' },
				date: '2023-01-01',
			};
			const fields: Field< {} >[] = [
				{
					id: 'user.name',
				},
				{
					id: 'user.email',
				},
				{
					id: 'date',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].setValue( {
				item,
				value: 'newValue',
			} );
			expect( result ).toEqual( { user: { name: 'newValue' } } );
		} );

		it( 'user.name.first', () => {
			const item = {
				user: {
					name: { first: 'firstName', last: 'lastName' },
					email: 'user@example.com',
				},
				date: '2023-01-01',
			};
			const fields: Field< {} >[] = [
				{
					id: 'user.name.first',
				},
				{
					id: 'user.name.last',
				},
				{
					id: 'user.email',
				},
				{
					id: 'date',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].setValue( {
				item,
				value: 'newValue',
			} );
			expect( result ).toEqual( {
				user: {
					name: { first: 'newValue' },
				},
			} );
		} );

		it( 'returns null for null value', () => {
			const item = { user: 'value', email: 'user@example.com' };
			const fields: Field< {} >[] = [
				{
					id: 'user',
				},
				{
					id: 'email',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].setValue( {
				item,
				value: null,
			} );
			expect( result ).toEqual( { user: null } );
		} );

		it( 'returns undefined for undefined value', () => {
			const item = { user: 'value', email: 'user@example.com' };
			const fields: Field< {} >[] = [
				{
					id: 'user',
				},
				{
					id: 'email',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].setValue( {
				item,
				value: undefined,
			} );
			expect( result ).toEqual( { user: undefined } );
		} );
	} );

	describe( 'filterBy', () => {
		it( 'returns the default field type definition if undefined for untyped field', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: false,
				operators: [ 'is', 'isNot' ],
			} );
		} );
		it( 'returns the default field type definition if undefined for untyped field (for primary filters)', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					filterBy: {
						isPrimary: true,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: true,
				operators: [ 'is', 'isNot' ],
			} );
		} );

		it( 'returns the field type definition for typed fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					type: 'integer',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: false,
				operators: [
					'is',
					'isNot',
					'lessThan',
					'greaterThan',
					'lessThanOrEqual',
					'greaterThanOrEqual',
					'between',
				],
			} );
		} );

		it( 'returns the field type definition for number fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'price',
					type: 'number',
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: false,
				operators: [
					'is',
					'isNot',
					'lessThan',
					'greaterThan',
					'lessThanOrEqual',
					'greaterThanOrEqual',
					'between',
				],
			} );
		} );

		it( 'returns the field type definition for typed fields (for primary filters)', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					type: 'integer',
					filterBy: {
						isPrimary: true,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: true,
				operators: [
					'is',
					'isNot',
					'lessThan',
					'greaterThan',
					'lessThanOrEqual',
					'greaterThanOrEqual',
					'between',
				],
			} );
		} );

		it( 'returns false if is false', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					filterBy: false,
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toBe( false );
		} );

		it( 'returns the config if it provides one', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					filterBy: {
						isPrimary: true,
						operators: [ 'is', 'isNot' ],
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: true,
				operators: [ 'is', 'isNot' ],
			} );
		} );

		it( 'returns false if the none of the operators are valid for the type', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					filterBy: {
						// @ts-expect-error `invalid` and `operator` are not members of the `Operator` union.
						operators: [ 'invalid', 'operator' ],
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toBe( false );
		} );

		it( 'returns false if the list of operators is empty', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					filterBy: {
						operators: [],
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toBe( false );
		} );

		it( 'removes invalid operators for the type', () => {
			const fields: Field< {} >[] = [
				{
					id: 'user',
					type: 'integer',
					filterBy: {
						isPrimary: true,
						// @ts-expect-error `invalid` is not a member of the `Operator` union.
						operators: [ 'invalid', 'lessThan' ],
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			const result = normalizedFields[ 0 ].filterBy;
			expect( result ).toStrictEqual( {
				isPrimary: true,
				operators: [ 'lessThan' ],
			} );
		} );

		it.each( [
			'integer',
			'number',
			'text',
			'email',
			'url',
			'telephone',
		] as const )(
			'removes the isAll operator for %s fields, whose values are scalars',
			( type ) => {
				const fields: Field< {} >[] = [
					{
						id: 'author',
						type,
						filterBy: {
							operators: [ 'isAny', 'isNone', 'isAll' ],
						},
					},
				];
				const normalizedFields = normalizeFields( fields );
				expect( normalizedFields[ 0 ].filterBy ).toStrictEqual( {
					isPrimary: false,
					operators: [ 'isAny', 'isNone' ],
				} );
				expect( normalizedFields[ 0 ].filter ).not.toHaveProperty(
					'isAll'
				);
			}
		);
	} );

	describe( 'validation normalization', () => {
		it( 'ignores string min/max rules on numeric fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'price',
					type: 'number',
					isValid: {
						min: '1',
						max: '10',
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].isValid.min ).toBeUndefined();
			expect( normalizedFields[ 0 ].isValid.max ).toBeUndefined();
		} );

		it( 'ignores numeric min/max rules on date-like fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'publishDate',
					type: 'date',
					isValid: {
						min: 1,
						max: 10,
					},
				},
				{
					id: 'publishedAt',
					type: 'datetime',
					isValid: {
						min: 1,
						max: 10,
					},
				},
				{
					id: 'opensAt',
					type: 'time',
					isValid: {
						min: 1,
						max: 10,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].isValid.min ).toBeUndefined();
			expect( normalizedFields[ 0 ].isValid.max ).toBeUndefined();
			expect( normalizedFields[ 1 ].isValid.min ).toBeUndefined();
			expect( normalizedFields[ 1 ].isValid.max ).toBeUndefined();
			expect( normalizedFields[ 2 ].isValid.min ).toBeUndefined();
			expect( normalizedFields[ 2 ].isValid.max ).toBeUndefined();
		} );
	} );

	describe( 'format normalization', () => {
		it( 'applies default format when not provided for date fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'publishDate',
					type: 'date',
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				date: expect.any( String ),
				weekStartsOn: expect.any( Number ),
			} );
		} );

		it( 'preserves custom format when provided', () => {
			const fields: Field< {} >[] = [
				{
					id: 'publishDate',
					type: 'date',
					format: {
						date: 'F j, Y',
						weekStartsOn: 1,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				date: 'F j, Y',
				weekStartsOn: 1,
			} );
		} );

		it( 'adds empty format for non-date field types', () => {
			const fields: Field< {} >[] = [
				{
					id: 'title',
					type: 'text',
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {} );
		} );

		it( 'applies default format for number fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'price',
					type: 'number',
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				separatorThousand: ',',
				separatorDecimal: '.',
				decimals: 2,
			} );
		} );

		it( 'preserves custom format for number fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'price',
					type: 'number',
					format: {
						separatorThousand: ' ',
						separatorDecimal: ',',
						decimals: 3,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				separatorThousand: ' ',
				separatorDecimal: ',',
				decimals: 3,
			} );
		} );

		it( 'applies partial custom format for number fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'price',
					type: 'number',
					format: {
						decimals: 0,
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				separatorThousand: ',',
				separatorDecimal: '.',
				decimals: 0,
			} );
		} );

		it( 'applies default format for integer fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'count',
					type: 'integer',
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				separatorThousand: ',',
			} );
		} );

		it( 'preserves custom format for integer fields', () => {
			const fields: Field< {} >[] = [
				{
					id: 'count',
					type: 'integer',
					format: {
						separatorThousand: '.',
					},
				},
			];
			const normalizedFields = normalizeFields( fields );
			expect( normalizedFields[ 0 ].format ).toEqual( {
				separatorThousand: '.',
			} );
		} );

		describe( 'invalid values', () => {
			// Fields can come from untyped JavaScript or serialized data, and
			// TypeScript accepts an explicit `undefined` for any of these keys.
			const getFormat = ( type: string, format: unknown ) =>
				normalizeFields( [
					{ id: 'field', type, format } as Field< {} >,
				] )[ 0 ].format;
			const getDefaultFormat = ( type: string ) =>
				normalizeFields( [ { id: 'field', type } as Field< {} > ] )[ 0 ]
					.format;

			it.each( [
				[ 'date', 'date', [ undefined, null, 123, {} ] ],
				[
					'date',
					'weekStartsOn',
					[
						undefined,
						null,
						-1,
						7,
						1.5,
						'',
						'1.5',
						'monday',
						NaN,
						{},
					],
				],
				[ 'datetime', 'datetime', [ undefined, null, 123, {} ] ],
				[ 'time', 'time', [ undefined, null, 123, {} ] ],
				[ 'number', 'separatorThousand', [ undefined, 5 ] ],
				[ 'number', 'separatorDecimal', [ undefined, null, 5 ] ],
				[
					'number',
					'decimals',
					[ undefined, null, -1, 101, 1.5, '', 'abc', NaN, Infinity ],
				],
				[ 'integer', 'separatorThousand', [ undefined, 5 ] ],
			] )(
				'falls back to the default %s `%s` for invalid values',
				( type, key, invalidValues ) => {
					const defaultFormat = getDefaultFormat( type );
					for ( const value of invalidValues ) {
						expect( getFormat( type, { [ key ]: value } ) ).toEqual(
							defaultFormat
						);
					}
				}
			);

			it( 'keeps the valid keys of a format that has an invalid key', () => {
				expect(
					getFormat( 'number', {
						decimals: 101,
						separatorDecimal: ',',
					} )
				).toEqual( {
					separatorThousand: ',',
					separatorDecimal: ',',
					decimals: 2,
				} );
			} );

			it.each( [
				[ 'weekStartsOn', [ undefined, null, 7, 1.5, 'monday', NaN ] ],
				[ 'decimals', [ undefined, null, 101, NaN ] ],
				[ 'time', [ undefined, null, 123, {} ] ],
			] )(
				'drops an invalid `%s` from a type that does not define it',
				( key, invalidValues ) => {
					// For example, a text field that uses the date control.
					for ( const value of invalidValues ) {
						expect(
							getFormat( 'text', { [ key ]: value, date: 'F j' } )
						).toEqual( { date: 'F j' } );
					}
				}
			);

			it( 'keeps keys that the type does not define', () => {
				expect( getFormat( 'text', { date: 'F j, Y' } ) ).toEqual( {
					date: 'F j, Y',
				} );
			} );

			it( 'converts numeric strings for `weekStartsOn` and `decimals`', () => {
				expect(
					getFormat( 'date', { weekStartsOn: '1' } )
				).toMatchObject( { weekStartsOn: 1 } );
				expect(
					getFormat( 'number', { decimals: ' 3 ' } )
				).toMatchObject( { decimals: 3 } );
			} );

			it.each( [ false, null ] )(
				'keeps showing no thousands separator for `%s`, as before',
				( separatorThousand ) => {
					expect(
						getFormat( 'integer', { separatorThousand } )
					).toEqual( { separatorThousand: '' } );
				}
			);

			it( 'accepts the bounds of the valid ranges', () => {
				expect(
					getFormat( 'date', { weekStartsOn: 6 } )
				).toMatchObject( { weekStartsOn: 6 } );
				expect(
					getFormat( 'number', { decimals: 100 } )
				).toMatchObject( { decimals: 100 } );
				expect(
					getFormat( 'integer', { separatorThousand: '' } )
				).toEqual( { separatorThousand: '' } );
			} );
		} );
	} );

	describe( 'sort', () => {
		it( 'uses field.sort when provided and passes extracted values', () => {
			const itemA = { measurements: { height: 120 } };
			const itemB = { measurements: { height: 80 } };
			const customSort = vi.fn( ( a, b, direction ) =>
				direction === 'asc' ? a - b : b - a
			);
			const fields: Field< typeof itemA >[] = [
				{
					id: 'height',
					type: 'number',
					getValue: ( { item } ) => item.measurements.height,
					sort: customSort,
				},
			];
			const normalizedFields = normalizeFields( fields );

			const result = normalizedFields[ 0 ].sort( itemA, itemB, 'asc' );
			expect( customSort ).toHaveBeenCalledWith( 120, 80, 'asc' );
			expect( result ).toBe( 40 );
		} );

		it( 'falls back to fieldType.sort when field.sort is not provided', () => {
			const itemA = { score: 10 };
			const itemB = { score: 25 };
			const fields: Field< typeof itemA >[] = [
				{
					id: 'score',
					type: 'number',
				},
			];
			const normalizedFields = normalizeFields( fields );

			const resultAsc = normalizedFields[ 0 ].sort( itemA, itemB, 'asc' );
			expect( resultAsc ).toBe( -15 );

			const resultDesc = normalizedFields[ 0 ].sort(
				itemA,
				itemB,
				'desc'
			);
			expect( resultDesc ).toBe( 15 );
		} );
	} );
} );
