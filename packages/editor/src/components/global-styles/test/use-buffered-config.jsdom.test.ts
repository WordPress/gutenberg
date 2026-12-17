import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from '@wordpress/element';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { useBufferedConfig } from '../use-buffered-config';

const config = ( padding: string ): GlobalStylesConfig => ( {
	styles: { spacing: { padding } },
	settings: {},
} );

function advance( ms: number ) {
	act( () => {
		vi.advanceTimersByTime( ms );
	} );
}

/**
 * Renders the hook on top of a stand-in for the store.
 *
 * @param commitDuration How long each store update takes, in milliseconds.
 */
function setup( commitDuration = 0 ) {
	const commit = vi.fn();
	const view = renderHook( () => {
		const [ stored, setStored ] = useState( config( '0px' ) );
		const [ value, onChange ] = useBufferedConfig( stored, ( next ) => {
			commit( next );
			now += commitDuration;
			setStored( next );
		} );
		return { stored, setStored, value, onChange };
	} );

	return {
		...view,
		commit,
		change: ( padding: string ) =>
			act( () => view.result.current.onChange( config( padding ) ) ),
		setStored: ( next: GlobalStylesConfig ) =>
			act( () => view.result.current.setStored( next ) ),
	};
}

// Extra time added by slow store updates, on top of the fake clock.
let now = 0;

// Makes one change, so that the hook has measured a slow store update.
function setupSlow() {
	const view = setup( 200 );
	view.change( '1px' );
	advance( 100 );
	expect( view.commit ).toHaveBeenCalledTimes( 1 );
	view.commit.mockClear();
	return view;
}

describe( 'useBufferedConfig', () => {
	beforeEach( () => {
		now = 0;
		vi.useFakeTimers();
		const fakeNow = performance.now.bind( performance );
		vi.spyOn( performance, 'now' ).mockImplementation(
			() => fakeNow() + now
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	} );

	it( 'shows a change before the store is updated', () => {
		const { result, change, commit } = setup();

		change( '1px' );

		expect( result.current.value ).toEqual( config( '1px' ) );
		expect( commit ).not.toHaveBeenCalled();
	} );

	it( 'keeps the store up to date during a drag when updates are fast', () => {
		const { change, commit } = setup();

		for ( let i = 1; i <= 10; i++ ) {
			change( `${ i }px` );
			advance( 20 );
		}

		expect( commit ).toHaveBeenCalledTimes( 10 );
	} );

	it( 'waits for a pause when updates are slow', () => {
		const { result, change, commit } = setupSlow();

		for ( let i = 2; i <= 10; i++ ) {
			change( `${ i }px` );
			advance( 20 );
		}
		expect( commit ).not.toHaveBeenCalled();
		expect( result.current.value ).toEqual( config( '10px' ) );

		advance( 150 );
		expect( commit ).toHaveBeenCalledTimes( 1 );
		expect( result.current.stored ).toEqual( config( '10px' ) );
	} );

	it.each( [
		[ 'the pointer is released', () => new Event( 'pointerup' ) ],
		[
			'the pointer is pressed elsewhere',
			() => new Event( 'pointerdown' ),
		],
		[ 'focus leaves the control', () => new Event( 'focusout' ) ],
		[
			'a shortcut is pressed',
			() => new KeyboardEvent( 'keydown', { key: 's', metaKey: true } ),
		],
	] )( 'updates the store right away when %s', ( _, createEvent ) => {
		const { change, commit } = setupSlow();

		change( '2px' );
		act( () => {
			document.dispatchEvent( createEvent() );
		} );

		expect( commit ).toHaveBeenCalledTimes( 1 );
		expect( commit ).toHaveBeenCalledWith( config( '2px' ) );
	} );

	it( 'keeps waiting when a key is pressed without a modifier', () => {
		const { change, commit } = setupSlow();

		change( '2px' );
		act( () => {
			document.dispatchEvent(
				new KeyboardEvent( 'keydown', { key: 'ArrowRight' } )
			);
		} );

		expect( commit ).not.toHaveBeenCalled();
	} );

	it( 'saves a pending change on unmount', () => {
		const { change, commit, unmount } = setupSlow();

		change( '2px' );
		unmount();

		expect( commit ).toHaveBeenCalledWith( config( '2px' ) );
	} );

	it( 'discards a pending change when the stored config changes elsewhere', () => {
		const { result, change, commit, setStored } = setupSlow();

		change( '2px' );
		setStored( config( '50px' ) );
		expect( result.current.value ).toEqual( config( '50px' ) );

		advance( 500 );
		expect( commit ).not.toHaveBeenCalled();
	} );

	it( 'keeps a pending change when the stored config is replaced with an equal one', () => {
		const { result, change, commit, setStored } = setupSlow();

		change( '2px' );
		setStored( config( '1px' ) );
		expect( result.current.value ).toEqual( config( '2px' ) );

		advance( 150 );
		expect( commit ).toHaveBeenCalledWith( config( '2px' ) );
	} );

	it( 'keeps a change made while the previous one is being stored', () => {
		const { result, change } = setupSlow();

		change( '2px' );
		act( () => {
			document.dispatchEvent( new Event( 'focusout' ) );
			result.current.onChange( config( '3px' ) );
		} );
		expect( result.current.value ).toEqual( config( '3px' ) );

		advance( 150 );
		expect( result.current.stored ).toEqual( config( '3px' ) );
	} );
} );
