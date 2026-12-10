import { describe, expect, it } from 'vitest';
import { reducer } from '../reducer';
import { setOpenView } from '../private-actions';

const initialState = reducer( undefined, { type: '@@INIT' } as any );

describe( 'reducer', () => {
	describe( 'rail', () => {
		it( 'starts with no section open', () => {
			expect( initialState.openViewId ).toBe( null );
		} );

		it( 'opens one section at a time', () => {
			const patterns = reducer( initialState, setOpenView( 'patterns' ) );
			const templates = reducer( patterns, setOpenView( 'templates' ) );
			expect( patterns.openViewId ).toBe( 'patterns' );
			expect( templates.openViewId ).toBe( 'templates' );
			expect( reducer( templates, setOpenView( null ) ).openViewId ).toBe(
				null
			);
		} );
	} );
} );
