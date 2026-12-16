import { getScrollContainer } from '@wordpress/dom';
import { getHiddenBlockAnchorTop, getNoteAnchorRect } from './utils/dom';
import type { NoteId } from './utils/types';

export interface BoardSnapshot {
	heights: Record< NoteId, number >;
	anchorRects: Record< NoteId, { top: number } >;
	canvas: Element | null | undefined;
	frameOffset: number;
	scrollbarWidth: number;
}

const EMPTY_SNAPSHOT: BoardSnapshot = {
	heights: {},
	anchorRects: {},
	canvas: null,
	frameOffset: 0,
	scrollbarWidth: 0,
};

function isSameTops(
	a: Record< string, { top: number } | undefined >,
	b: Record< string, { top: number } | undefined >
) {
	const keys = Object.keys( a );
	return (
		keys.length === Object.keys( b ).length &&
		keys.every( ( key ) => a[ key ]?.top === b[ key ]?.top )
	);
}

function isSameHeights(
	a: Record< string, number | undefined >,
	b: Record< string, number | undefined >
) {
	const keys = Object.keys( a );
	return (
		keys.length === Object.keys( b ).length &&
		keys.every( ( key ) => a[ key ] === b[ key ] )
	);
}

/**
 * Measures the floating notes layout inputs from the DOM.
 *
 * All DOM reads happen in one place, the `ResizeObserver` callback, which runs
 * after layout and before paint. Registering or unregistering a thread, or an
 * inline style change in the canvas, asks the observer for a new pass instead
 * of measuring directly. The observers only exist while the store has
 * subscribers.
 *
 * @return Store.
 */
export function createBoardStore() {
	const listeners = new Set< () => void >();
	const blockRefs = new Map< NoteId, HTMLElement | null >();
	const clientIds = new Map< NoteId, string | null | undefined >();
	const floatingRefs = new Map< NoteId, HTMLElement >();
	const idByElement = new WeakMap< Element, NoteId >();
	const heights: Record< NoteId, number > = {};
	let rootEl: Element | null = null;
	let canvas: Element | null | undefined = null;
	let frameEl: Element | null = null;
	let observer: ResizeObserver | null = null;
	let styleObserver: MutationObserver | null = null;
	let blockOrder: string[] = [];
	let snapshot = EMPTY_SNAPSHOT;

	function measure() {
		// Anchors are stored in canvas content-space, so scrolling alone
		// never changes the snapshot.
		const scrollTop = canvas?.scrollTop ?? 0;
		const anchorRects: Record< NoteId, { top: number } > = {};
		for ( const [ id, blockEl ] of blockRefs ) {
			// A hidden block has no element once it is deselected.
			const top = blockEl
				? getNoteAnchorRect( id, blockEl ).top
				: getHiddenBlockAnchorTop(
						clientIds.get( id ) ?? undefined,
						blockOrder,
						rootEl?.ownerDocument
					);
			if ( top !== null ) {
				anchorRects[ id ] = { top: top + scrollTop };
			}
		}

		// Threads are positioned in their container, while anchors are read
		// in the canvas frame's viewport. Anything above the canvas (e.g. a
		// notice) moves the frame away from the container.
		const containerEl = [ ...floatingRefs.values() ][ 0 ]?.offsetParent;
		const frameOffset =
			frameEl && containerEl
				? frameEl.getBoundingClientRect().top -
					containerEl.getBoundingClientRect().top
				: 0;

		// The scrollbar toggles with the content height.
		const view = rootEl?.ownerDocument.defaultView;
		const scrollbarWidth = view
			? view.innerWidth - view.document.documentElement.clientWidth
			: 0;

		if (
			canvas === snapshot.canvas &&
			frameOffset === snapshot.frameOffset &&
			scrollbarWidth === snapshot.scrollbarWidth &&
			isSameHeights( heights, snapshot.heights ) &&
			isSameTops( anchorRects, snapshot.anchorRects )
		) {
			return;
		}

		snapshot = {
			heights: { ...heights },
			anchorRects,
			canvas,
			frameOffset,
			scrollbarWidth,
		};
		for ( const listener of listeners ) {
			listener();
		}
	}

	function onResize( entries: ResizeObserverEntry[] ) {
		for ( const entry of entries ) {
			const id = idByElement.get( entry.target );
			if ( id !== undefined ) {
				heights[ id ] = entry.borderBoxSize[ 0 ].blockSize;
			}
		}
		measure();
	}

	// A new observation always reports once, so re-observing the root makes
	// the observer run another pass before the next paint.
	function requestMeasure() {
		if ( ! observer ) {
			return;
		}
		if ( rootEl ) {
			observer.unobserve( rootEl );
			observer.observe( rootEl );
		} else {
			// Without a root there is nothing to read from the DOM.
			measure();
		}
	}

	// The block move animation offsets blocks with a transform, which resizes
	// nothing. Measure once it clears, not on every animation frame.
	function onStyleChange( records: MutationRecord[] ) {
		if (
			records.some(
				( { target } ) => ! ( target as HTMLElement ).style.transform
			)
		) {
			requestMeasure();
		}
	}

	// With every noted block hidden there is no block to climb from. The
	// canvas is iframed unless something (e.g. meta boxes) prevents it.
	function findCanvasRoot() {
		const doc = [ ...floatingRefs.values() ][ 0 ]?.ownerDocument;
		const canvasDoc =
			doc?.querySelector( 'iframe[name="editor-canvas"]' )
				?.contentDocument ?? doc;
		return canvasDoc?.querySelector( '.is-root-container' ) ?? null;
	}

	// Watch the block-list root, so editing, adding or removing any block
	// re-anchors the threads after it. Climbing to the root also keeps nested
	// scroll containers (e.g. a Group with overflow:auto) from shadowing the
	// canvas.
	function syncRoot() {
		const blockEl = [ ...blockRefs.values() ].find( Boolean );
		const nextRootEl =
			blockEl?.closest( '.is-root-container' ) ??
			blockEl ??
			findCanvasRoot();
		if ( nextRootEl === rootEl ) {
			return;
		}
		rootEl = nextRootEl;
		canvas = rootEl ? getScrollContainer( rootEl ) : null;
		frameEl = rootEl?.ownerDocument.defaultView?.frameElement ?? null;
		// Root changes are rare, so start over rather than swap targets.
		if ( observer ) {
			disconnect();
			connect();
		}
	}

	function connect() {
		observer = new window.ResizeObserver( onResize );
		styleObserver = new window.MutationObserver( onStyleChange );
		const targets = [
			...floatingRefs.values(),
			rootEl,
			// Content above the root (e.g. the post title) moves it without
			// resizing it, but grows its parent.
			rootEl?.parentElement,
			// Content above the canvas moves the frame and shrinks it.
			frameEl,
		];
		for ( const target of targets ) {
			if ( target ) {
				observer.observe( target );
			}
		}
		if ( rootEl ) {
			styleObserver.observe( rootEl, {
				subtree: true,
				attributeFilter: [ 'style' ],
			} );
		}
	}

	function disconnect() {
		observer!.disconnect();
		styleObserver!.disconnect();
		observer = null;
		styleObserver = null;
	}

	function untrackFloating( id: NoteId ) {
		const floatingEl = floatingRefs.get( id );
		if ( floatingEl ) {
			observer?.unobserve( floatingEl );
			idByElement.delete( floatingEl );
			floatingRefs.delete( id );
		}
	}

	return {
		subscribe( listener: () => void ) {
			listeners.add( listener );
			if ( ! observer ) {
				connect();
			}
			return () => {
				listeners.delete( listener );
				if ( listeners.size === 0 ) {
					disconnect();
				}
			};
		},

		getSnapshot() {
			return snapshot;
		},

		requestMeasure,

		// Document order of every block, to place the threads of hidden blocks.
		setBlockOrder( orderedClientIds: string[] ) {
			blockOrder = orderedClientIds;
		},

		registerThread(
			id: NoteId,
			blockEl: HTMLElement | null,
			floatingEl: HTMLElement,
			clientId?: string | null
		) {
			blockRefs.set( id, blockEl );
			clientIds.set( id, clientId );
			if ( floatingRefs.get( id ) !== floatingEl ) {
				untrackFloating( id );
				floatingRefs.set( id, floatingEl );
				idByElement.set( floatingEl, id );
				observer?.observe( floatingEl );
			}
			syncRoot();
			requestMeasure();
		},

		unregisterThread( id: NoteId ) {
			blockRefs.delete( id );
			clientIds.delete( id );
			untrackFloating( id );
			delete heights[ id ];
			syncRoot();
			requestMeasure();
		},
	};
}
