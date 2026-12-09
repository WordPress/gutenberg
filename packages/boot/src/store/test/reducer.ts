import { describe, expect, it } from 'vitest';
import { reducer } from '../reducer';
import { setIsRailOpen, setOpenView, toggleRail } from '../private-actions';

const initialState = reducer( undefined, { type: '@@INIT' } as any );

describe( 'reducer', () => {
	describe( 'rail', () => {
		it( 'starts hidden, with no view open', () => {
			expect( initialState.isRailOpen ).toBe( false );
			expect( initialState.openViewId ).toBe( null );
		} );

		it( 'shows and hides the rail', () => {
			const shown = reducer( initialState, setIsRailOpen( true ) );
			expect( shown.isRailOpen ).toBe( true );
			expect( reducer( shown, setIsRailOpen( false ) ).isRailOpen ).toBe(
				false
			);
		} );

		it( 'toggles from the state it is in, not the one a caller last saw', () => {
			const once = reducer( initialState, toggleRail() );
			const twice = reducer( once, toggleRail() );
			expect( once.isRailOpen ).toBe( true );
			expect( twice.isRailOpen ).toBe( false );
		} );

		it( 'opens one view at a time', () => {
			const shown = reducer( initialState, setIsRailOpen( true ) );
			const patterns = reducer( shown, setOpenView( 'patterns' ) );
			const templates = reducer( patterns, setOpenView( 'templates' ) );
			expect( patterns.openViewId ).toBe( 'patterns' );
			expect( templates.openViewId ).toBe( 'templates' );
			expect( reducer( templates, setOpenView( null ) ).openViewId ).toBe(
				null
			);
		} );

		it.each( [
			[ 'hiding', setIsRailOpen( false ) ],
			[ 'toggling', toggleRail() ],
		] )( 'closes the open view when %s the rail', ( _, action ) => {
			const withView = reducer(
				reducer( initialState, setIsRailOpen( true ) ),
				setOpenView( 'patterns' )
			);
			const hidden = reducer( withView, action );
			expect( hidden.isRailOpen ).toBe( false );
			expect( hidden.openViewId ).toBe( null );
		} );

		it( 'keeps the open view when the rail is shown again while shown', () => {
			const withView = reducer(
				reducer( initialState, setIsRailOpen( true ) ),
				setOpenView( 'patterns' )
			);
			expect(
				reducer( withView, setIsRailOpen( true ) ).openViewId
			).toBe( 'patterns' );
		} );
	} );
} );
