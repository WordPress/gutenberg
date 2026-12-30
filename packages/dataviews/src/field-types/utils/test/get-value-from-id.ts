import { describe, expect, it } from 'vitest';
import getValueFromId from '../get-value-from-id';

describe( 'getValueFromId', () => {
	it( 'returns the value of a top-level id', () => {
		expect( getValueFromId( 'title' )( { item: { title: 'Hi' } } ) ).toBe(
			'Hi'
		);
	} );

	it( 'returns the value of a dotted id', () => {
		expect(
			getValueFromId( 'meta.nested.key' )( {
				item: { meta: { nested: { key: 'value' } } },
			} )
		).toBe( 'value' );
	} );

	it( 'returns falsy values as they are', () => {
		expect( getValueFromId( 'a' )( { item: { a: 0 } } ) ).toBe( 0 );
		expect( getValueFromId( 'a' )( { item: { a: '' } } ) ).toBe( '' );
		expect( getValueFromId( 'a' )( { item: { a: null } } ) ).toBeNull();
	} );

	it( 'returns undefined when a top-level id is missing', () => {
		expect( getValueFromId( 'title' )( { item: {} } ) ).toBeUndefined();
	} );

	it( 'returns undefined when the last segment of a dotted id is missing', () => {
		expect(
			getValueFromId( 'meta.key' )( { item: { meta: {} } } )
		).toBeUndefined();
	} );

	it( 'returns undefined when the first segment of a dotted id is missing', () => {
		expect( getValueFromId( 'meta.key' )( { item: {} } ) ).toBeUndefined();
		expect(
			getValueFromId( 'meta.nested.key' )( { item: {} } )
		).toBeUndefined();
	} );

	it( 'returns undefined when an intermediate segment is null or undefined', () => {
		expect(
			getValueFromId( 'meta.key' )( { item: { meta: null } } )
		).toBeUndefined();
		expect(
			getValueFromId( 'meta.key' )( { item: { meta: undefined } } )
		).toBeUndefined();
		expect(
			getValueFromId( 'meta.nested.key' )( {
				item: { meta: { nested: null } },
			} )
		).toBeUndefined();
	} );

	it( 'ignores inherited properties', () => {
		expect( getValueFromId( 'toString' )( { item: {} } ) ).toBeUndefined();
		expect(
			getValueFromId( 'meta.toString' )( { item: { meta: {} } } )
		).toBeUndefined();
	} );
} );
