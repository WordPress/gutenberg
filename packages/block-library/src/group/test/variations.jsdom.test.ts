import { describe, expect, test } from 'vitest';
import variations from '../variations';

describe( 'Group block variations', () => {
	test( 'group-row and group-stack share the same flexWrap default', () => {
		const rowVariation = variations.find(
			( variation ) => variation.name === 'group-row'
		);
		const stackVariation = variations.find(
			( variation ) => variation.name === 'group-stack'
		);

		expect( rowVariation?.attributes?.layout?.flexWrap ).toBe( 'nowrap' );
		expect( stackVariation?.attributes?.layout?.flexWrap ).toBe( 'nowrap' );
		expect( stackVariation?.attributes?.layout?.orientation ).toBe(
			'vertical'
		);
	} );

	test( 'group-stack matches existing vertical flex blocks without flexWrap', () => {
		const stackVariation = variations.find(
			( variation ) => variation.name === 'group-stack'
		);

		expect( stackVariation?.isActive ).toEqual( [
			'layout.type',
			'layout.orientation',
		] );
	} );
} );
