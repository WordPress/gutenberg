import { describe, expect, it } from 'vitest';
import { isSavingMetaBoxes, metaBoxLocations } from '../reducer';
import type { EditPostAction } from '../types';

describe( 'state', () => {
	describe( 'isSavingMetaBoxes', () => {
		it( 'should return default state', () => {
			const actual = isSavingMetaBoxes( undefined, {} as EditPostAction );
			expect( actual ).toBe( false );
		} );

		it( 'should set saving flag to true', () => {
			const action = {
				type: 'REQUEST_META_BOX_UPDATES',
			} as EditPostAction;
			const actual = isSavingMetaBoxes( false, action );

			expect( actual ).toBe( true );
		} );

		it( 'should set saving flag to false', () => {
			const action = {
				type: 'META_BOX_UPDATES_SUCCESS',
			} as EditPostAction;
			const actual = isSavingMetaBoxes( true, action );

			expect( actual ).toBe( false );
		} );
	} );

	describe( 'metaBoxLocations()', () => {
		it( 'should return default state', () => {
			const state = metaBoxLocations( undefined, {} as EditPostAction );

			expect( state ).toEqual( {} );
		} );

		it( 'should set the active meta box locations', () => {
			const action = {
				type: 'SET_META_BOXES_PER_LOCATIONS',
				metaBoxesPerLocation: {
					normal: [ { id: 'postcustom', title: 'Custom Fields' } ],
				},
			} as EditPostAction;

			const state = metaBoxLocations( undefined, action );

			expect( state ).toEqual( {
				normal: [ { id: 'postcustom', title: 'Custom Fields' } ],
			} );
		} );

		it( 'should merge new meta box locations into the existing ones', () => {
			const oldState = {
				normal: [
					{ id: 'a', title: 'A' },
					{ id: 'b', title: 'B' },
				],
				side: [ { id: 's', title: 'S' } ],
			};
			const action = {
				type: 'SET_META_BOXES_PER_LOCATIONS',
				metaBoxesPerLocation: {
					normal: [
						{ id: 'b', title: 'B-updated' },
						{ id: 'c', title: 'C' },
					],
					advanced: [ { id: 'd', title: 'D' } ],
				},
			} as EditPostAction;
			const newState = metaBoxLocations( oldState, action );
			expect( newState ).toEqual( {
				normal: [
					{ id: 'a', title: 'A' },
					{ id: 'b', title: 'B-updated' },
					{ id: 'c', title: 'C' },
				],
				advanced: [ { id: 'd', title: 'D' } ],
				side: [ { id: 's', title: 'S' } ],
			} );
		} );
	} );
} );
