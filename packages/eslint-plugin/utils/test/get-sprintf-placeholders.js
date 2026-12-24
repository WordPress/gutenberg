import { describe, expect, test } from 'vitest';
import {
	getSprintfPlaceholders,
	getSprintfArgumentPositions,
} from '../get-sprintf-placeholders';

const raws = ( string ) =>
	getSprintfPlaceholders( string ).map( ( { raw } ) => raw );

describe( 'getSprintfPlaceholders', () => {
	test( 'finds unordered, ordered and named placeholders', () => {
		expect( getSprintfPlaceholders( 'a %s b %2$d c %(name).2f' ) ).toEqual(
			[
				{
					raw: '%s',
					start: 2,
					end: 4,
					position: null,
					name: null,
					type: 's',
					isOrdered: false,
					hasStarPrecision: false,
				},
				{
					raw: '%2$d',
					start: 7,
					end: 11,
					position: 2,
					name: null,
					type: 'd',
					isOrdered: true,
					hasStarPrecision: false,
				},
				{
					raw: '%(name).2f',
					start: 14,
					end: 24,
					position: null,
					name: 'name',
					type: 'f',
					isOrdered: true,
					hasStarPrecision: false,
				},
			]
		);
	} );

	test( 'skips escaped percent signs, matching left to right', () => {
		expect( raws( '100%%' ) ).toEqual( [] );
		expect( raws( '%%s' ) ).toEqual( [] );
		expect( raws( '%%%s' ) ).toEqual( [ '%s' ] );
		expect( raws( '%%%%s' ) ).toEqual( [] );
	} );

	test( 'treats a percent conversion with flags as an escape, like sprintf', () => {
		expect( raws( 'Save 20% %s' ) ).toEqual( [] );
		expect( raws( '%1$%' ) ).toEqual( [] );
	} );

	test( 'reads a space flag as part of a placeholder, like sprintf', () => {
		expect( raws( '50% done' ) ).toEqual( [ '% d' ] );
	} );

	test( 'detects precision read from an argument', () => {
		expect( getSprintfPlaceholders( '%.*f' )[ 0 ].hasStarPrecision ).toBe(
			true
		);
	} );

	test( 'returns no placeholders for plain text', () => {
		expect( raws( 'Hello world' ) ).toEqual( [] );
	} );
} );

describe( 'getSprintfArgumentPositions', () => {
	const positions = ( string ) =>
		getSprintfArgumentPositions( getSprintfPlaceholders( string ) );

	test( 'reads unordered placeholders in order', () => {
		expect( positions( '%s %d' ) ).toEqual( {
			positions: [ 1, 2 ],
			requiredArgumentCount: 2,
		} );
	} );

	test( 'reads ordered placeholders by position, including repeats', () => {
		expect( positions( '%2$s %1$s %2$s' ) ).toEqual( {
			positions: [ 2, 1, 2 ],
			requiredArgumentCount: 2,
		} );
	} );

	test( 'advances the counter for ordered placeholders, like sprintf', () => {
		expect( positions( '%1$s %s' ) ).toEqual( {
			positions: [ 1, 2 ],
			requiredArgumentCount: 2,
		} );
	} );

	test( 'reads precision from the argument before the value', () => {
		expect( positions( '%.*f' ) ).toEqual( {
			positions: [ 2 ],
			requiredArgumentCount: 2,
		} );
	} );

	test( 'does not count arguments for named placeholders', () => {
		expect( positions( '%(count)d %s' ) ).toEqual( {
			positions: [ null, 1 ],
			requiredArgumentCount: null,
		} );
	} );
} );
