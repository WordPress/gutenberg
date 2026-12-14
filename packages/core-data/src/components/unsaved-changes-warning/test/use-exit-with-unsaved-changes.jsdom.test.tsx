import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import UnsavedChangesWarning from '..';
import { skipNextUnsavedChangesWarning } from '../skip-warning';
import { useExitWithUnsavedChanges } from '../use-exit-with-unsaved-changes';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	return {
		...( await importOriginal() ),
		useSelect: vi.fn(),
	};
} );

function mockDirtyRecords( records: Array< unknown > ) {
	( useSelect as Mock ).mockReturnValue( {
		__experimentalGetDirtyEntityRecords: () => records,
	} );
}

const DIRTY = [ { kind: 'root', name: 'site' } ];

function ExitLink( { target }: { target?: string } ) {
	const { onExitClick, pendingExit } = useExitWithUnsavedChanges();
	return (
		<>
			<a
				href="/wp-admin/"
				target={ target }
				onClick={ ( event ) => {
					onExitClick( event );
					// jsdom does not navigate, and logs an error if asked to.
					event.preventDefault();
				} }
			>
				Exit
			</a>
			{ pendingExit && (
				<button onClick={ pendingExit.cancel }>Cancel</button>
			) }
		</>
	);
}

// Clicks the link and returns whether the hook held it back.
function clickExit( init?: MouseEventInit ) {
	fireEvent.click( screen.getByRole( 'link', { name: 'Exit' } ), init );
	return !! screen.queryByRole( 'button', { name: 'Cancel' } );
}

describe( 'useExitWithUnsavedChanges', () => {
	it( 'follows the link when there are no unsaved changes', () => {
		mockDirtyRecords( [] );
		render( <ExitLink /> );

		expect( clickExit() ).toBe( false );
	} );

	it( 'holds the link back when there are unsaved changes', () => {
		mockDirtyRecords( DIRTY );
		render( <ExitLink /> );

		expect( clickExit() ).toBe( true );
	} );

	it( 'stays in the editor when the exit is cancelled', () => {
		mockDirtyRecords( DIRTY );
		render( <ExitLink /> );
		clickExit();

		fireEvent.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect(
			screen.queryByRole( 'button', { name: 'Cancel' } )
		).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'with a modifier key', { metaKey: true }, undefined ],
		[ 'with the middle button', { button: 1 }, undefined ],
		[ 'in a new tab', {}, '_blank' ],
	] )( 'follows a link opened %s', ( _name, init, target ) => {
		mockDirtyRecords( DIRTY );
		render( <ExitLink target={ target } /> );

		expect( clickExit( init ) ).toBe( false );
	} );
} );

describe( 'UnsavedChangesWarning', () => {
	afterEach( () => {
		vi.useRealTimers();
	} );

	// Returns whether the warning asked the browser to prompt the user.
	function dispatchBeforeUnload() {
		const event = new Event( 'beforeunload' );
		// jsdom has no `BeforeUnloadEvent`, so record the message it is given.
		Object.defineProperty( event, 'returnValue', {
			value: '',
			writable: true,
		} );
		window.dispatchEvent( event );
		return ( event.returnValue as unknown ) !== '';
	}

	it( 'warns when there are unsaved changes', () => {
		mockDirtyRecords( DIRTY );
		render( <UnsavedChangesWarning /> );

		expect( dispatchBeforeUnload() ).toBe( true );
	} );

	it( 'skips one warning for a user leaving without saving', () => {
		vi.useFakeTimers();
		mockDirtyRecords( DIRTY );
		render( <UnsavedChangesWarning /> );

		skipNextUnsavedChangesWarning();
		expect( dispatchBeforeUnload() ).toBe( false );

		vi.runAllTimers();
		expect( dispatchBeforeUnload() ).toBe( true );
	} );
} );
