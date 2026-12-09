import { describe, expect, it } from 'vitest';
import deepFreeze from 'deep-freeze';
import { widgetSavingLock } from '../reducer';
import type { EditWidgetsAction } from '../types';

describe( 'state', () => {
	describe( 'widgetSavingLock', () => {
		it( 'returns empty object by default', () => {
			const state = widgetSavingLock(
				undefined,
				{} as EditWidgetsAction
			);

			expect( state ).toEqual( {} );
		} );

		it( 'returns correct widget saving locks when locks added and removed', () => {
			let state = widgetSavingLock( undefined, {
				type: 'LOCK_WIDGET_SAVING',
				lockName: 'test-lock',
			} );

			expect( state ).toEqual( {
				'test-lock': true,
			} );

			state = widgetSavingLock( deepFreeze( state ), {
				type: 'LOCK_WIDGET_SAVING',
				lockName: 'test-lock-2',
			} );

			expect( state ).toEqual( {
				'test-lock': true,
				'test-lock-2': true,
			} );

			state = widgetSavingLock( deepFreeze( state ), {
				type: 'UNLOCK_WIDGET_SAVING',
				lockName: 'test-lock',
			} );

			expect( state ).toEqual( {
				'test-lock-2': true,
			} );

			state = widgetSavingLock( deepFreeze( state ), {
				type: 'UNLOCK_WIDGET_SAVING',
				lockName: 'test-lock-2',
			} );

			expect( state ).toEqual( {} );
		} );
	} );
} );
