import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	startGridItemDrag,
	startGridItemPointerDrag,
	subscribeToGridItemPointerDrag,
} from '../start-grid-item-drag';
import { blockDragOffsets } from '../../block-draggable/drag-offset';

function setUp( { fromBody = false } = {} ) {
	const blockElement = document.createElement( 'div' );
	const handle = document.createElement( 'div' );
	Object.assign( blockElement.style, {
		position: 'fixed',
		left: '100px',
		top: '50px',
		width: '200px',
		height: '80px',
		margin: '0',
	} );
	document.body.append( blockElement, handle );
	const dataTransfer = {
		clearData: vi.fn(),
		setData: vi.fn(),
		setDragImage: vi.fn(),
	};
	const event = new window.Event( 'dragstart', {
		bubbles: true,
	} ) as Event & { dataTransfer: typeof dataTransfer };
	event.dataTransfer = dataTransfer;
	Object.defineProperty( event, 'target', {
		value: fromBody ? blockElement : handle,
	} );
	Object.assign( event, { clientX: 130, clientY: 60 } );
	const startDraggingBlocks = vi.fn();
	const stopDraggingBlocks = vi.fn();
	// @ts-expect-error The test passes a plain event with a partial data transfer.
	startGridItemDrag( event, {
		clientId: 'block',
		rootClientId: 'grid',
		blockElement,
		startDraggingBlocks,
		stopDraggingBlocks,
	} );
	return {
		blockElement,
		handle,
		dataTransfer,
		startDraggingBlocks,
		stopDraggingBlocks,
	};
}

describe( 'startGridItemDrag', () => {
	afterEach( () => {
		document.body.replaceChildren();
	} );

	it( 'sets the dragged block as the drag data', () => {
		const { dataTransfer } = setUp();
		expect( dataTransfer.setData ).toHaveBeenCalledWith(
			'wp-blocks',
			JSON.stringify( {
				type: 'block',
				srcClientIds: [ 'block' ],
				srcRootClientId: 'grid',
			} )
		);
		expect( dataTransfer.setDragImage ).toHaveBeenCalled();
	} );

	it( 'dims the block and starts dragging on the first dragover', () => {
		const { blockElement, startDraggingBlocks } = setUp();
		expect( blockElement ).toHaveStyle( { opacity: '0.5' } );
		expect( startDraggingBlocks ).not.toHaveBeenCalled();
		document.dispatchEvent( new window.Event( 'dragover' ) );
		document.dispatchEvent( new window.Event( 'dragover' ) );
		expect( startDraggingBlocks ).toHaveBeenCalledTimes( 1 );
		expect( startDraggingBlocks ).toHaveBeenCalledWith( [ 'block' ] );
	} );

	it( 'ends the drag once, when the handle the drag started on gets dragend', () => {
		const { blockElement, handle, stopDraggingBlocks } = setUp();
		document.dispatchEvent( new window.Event( 'dragover' ) );
		handle.dispatchEvent(
			new window.Event( 'dragend', { bubbles: true } )
		);
		expect( stopDraggingBlocks ).toHaveBeenCalledTimes( 1 );
		expect( blockElement ).not.toHaveStyle( { opacity: '0.5' } );
		document.dispatchEvent( new window.Event( 'drop' ) );
		expect( stopDraggingBlocks ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'records where the block was grabbed for the length of the drag', () => {
		const { blockElement } = setUp();
		expect( blockDragOffsets.get( blockElement ) ).toEqual( {
			topLeft: { x: 30, y: 10 },
			topRight: { x: -170, y: 10 },
		} );
		blockElement.dispatchEvent(
			new window.Event( 'dragend', { bubbles: true } )
		);
		expect( blockDragOffsets.has( blockElement ) ).toBe( false );
	} );
} );

describe( 'startGridItemPointerDrag', () => {
	it( 'tells every listener which drop zone is under the touch', () => {
		const blockElement = document.createElement( 'div' );
		const handle = document.createElement( 'div' );
		handle.setPointerCapture = vi.fn();
		const dropZone = document.createElement( 'div' );
		dropZone.className = 'block-editor-grid-visualizer__drop-zone';
		const elementsFromPoint = vi.fn( () => [ handle, dropZone ] );
		document.elementsFromPoint = elementsFromPoint;
		document.body.append( blockElement, handle, dropZone );
		const listeners = [ vi.fn(), vi.fn() ];
		const unsubscribes = listeners.map( subscribeToGridItemPointerDrag );

		startGridItemPointerDrag(
			new window.PointerEvent( 'pointerdown', { pointerId: 1 } ),
			{
				clientId: 'block',
				blockElement,
				handle,
				startDraggingBlocks: vi.fn(),
				stopDraggingBlocks: vi.fn(),
			}
		);
		document.dispatchEvent(
			new window.PointerEvent( 'pointermove', {
				pointerId: 1,
				clientX: 10,
				clientY: 20,
			} )
		);
		unsubscribes.forEach( ( unsubscribe ) => unsubscribe() );

		expect( elementsFromPoint ).toHaveBeenCalledTimes( 1 );
		for ( const listener of listeners ) {
			expect( listener ).toHaveBeenCalledWith( {
				type: 'move',
				clientX: 10,
				clientY: 20,
				dropZone,
			} );
		}
	} );
} );
