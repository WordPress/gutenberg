import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getScrollContainer } from '@wordpress/dom';
import { createBoardStore } from '../board-store';

vi.mock( import( '@wordpress/dom' ), () => ( {
	getScrollContainer: vi.fn(),
} ) );

let observers: FakeResizeObserver[];

type ResizeCallback = (
	entries: Array< {
		target: Element;
		borderBoxSize: Array< { blockSize: number } >;
	} >
) => void;

class FakeResizeObserver {
	callback: ResizeCallback;
	targets: Set< Element >;

	constructor( callback: ResizeCallback ) {
		this.callback = callback;
		this.targets = new Set();
		observers.push( this );
	}
	observe( target: Element ) {
		this.targets.add( target );
	}
	unobserve( target: Element ) {
		this.targets.delete( target );
	}
	disconnect() {
		this.targets.clear();
	}
}

// Like the browser, only observers watching the element are notified.
function resize( target: Element, blockSize: number ) {
	for ( const observer of observers ) {
		if ( observer.targets.has( target ) ) {
			observer.callback( [
				{ target, borderBoxSize: [ { blockSize } ] },
			] );
		}
	}
}

describe( 'createBoardStore', () => {
	beforeEach( () => {
		observers = [];
		vi.mocked( getScrollContainer ).mockReturnValue( {
			scrollTop: 0,
		} as unknown as Element );
		vi.stubGlobal( 'ResizeObserver', FakeResizeObserver );
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	// StrictMode unsubscribes and resubscribes on mount; CI e2e runs
	// without it.
	it( 'keeps measuring after resubscribing', () => {
		const store = createBoardStore();
		const root = document.createElement( 'div' );
		root.className = 'is-root-container';
		const blockEl = document.createElement( 'p' );
		root.appendChild( blockEl );
		blockEl.getBoundingClientRect = () => ( { top: 100 } ) as DOMRect;
		const floatingEl = document.createElement( 'div' );

		const unsubscribe = store.subscribe( () => {} );
		store.registerThread( 1, blockEl, floatingEl );
		unsubscribe();
		const listener = vi.fn();
		store.subscribe( listener );

		resize( floatingEl, 80 );

		expect( listener ).toHaveBeenCalled();
		expect( store.getSnapshot().heights ).toEqual( { 1: 80 } );
	} );
	it( 'finds the block list from an anchor outside it', () => {
		const store = createBoardStore();
		const title = document.createElement( 'h1' );
		const root = document.createElement( 'div' );
		root.className = 'is-root-container';
		document.body.append( title, root );
		title.getBoundingClientRect = () => ( { top: 40 } ) as DOMRect;
		const floatingEl = document.createElement( 'div' );

		const unsubscribe = store.subscribe( () => {} );
		store.registerThread( 1, title, floatingEl );
		resize( root, 0 );

		expect( getScrollContainer ).toHaveBeenLastCalledWith( root );
		expect( store.getSnapshot().anchorRects[ 1 ] ).toEqual( { top: 40 } );

		unsubscribe();
		title.remove();
		root.remove();
	} );
} );
