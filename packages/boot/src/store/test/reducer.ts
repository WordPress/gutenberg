import { describe, expect, it } from 'vitest';
import { reducer } from '../reducer';
import { setIsRailOpen, setOpenView } from '../private-actions';

const initialState = reducer( undefined, { type: '@@INIT' } as any );

describe( 'reducer', () => {
	describe( 'rail', () => {
		it( 'starts on screen, with no section open', () => {
			expect( initialState.isRailOpen ).toBe( true );
			expect( initialState.openViewId ).toBe( null );
		} );

		it( 'keeps the rail on screen or not, as asked', () => {
			const hidden = reducer( initialState, setIsRailOpen( false ) );
			expect( hidden.isRailOpen ).toBe( false );
			expect( reducer( hidden, setIsRailOpen( true ) ).isRailOpen ).toBe(
				true
			);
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

		it( 'opens a section while the rail is off screen, from the menu', () => {
			const hidden = reducer( initialState, setIsRailOpen( false ) );
			expect(
				reducer( hidden, setOpenView( 'styles' ) ).openViewId
			).toBe( 'styles' );
		} );

		it( 'leaves the open section alone when the rail goes off screen', () => {
			const withSection = reducer(
				initialState,
				setOpenView( 'patterns' )
			);
			const hidden = reducer( withSection, setIsRailOpen( false ) );
			expect( hidden.isRailOpen ).toBe( false );
			expect( hidden.openViewId ).toBe( 'patterns' );
		} );
	} );
} );
