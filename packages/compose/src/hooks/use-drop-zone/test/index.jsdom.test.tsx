import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from '@wordpress/element';
import useDropZone from '../';

describe( 'useDropZone', () => {
	const ComponentWithWrapperDropZone = () => {
		const [ dropZoneElement, setDropZoneElement ] =
			useState< HTMLDivElement | null >( null );
		const dropZoneRef = useDropZone( {
			dropZoneElement,
		} );

		return (
			<div role="main" ref={ setDropZoneElement }>
				<div role="region" ref={ dropZoneRef }>
					<div>Drop Zone</div>
				</div>
			</div>
		);
	};

	const ComponentWithoutWrapperDropZone = () => {
		const dropZoneRef = useDropZone( {} );

		return (
			<div role="main">
				<div role="region" ref={ dropZoneRef }>
					<div>Drop Zone</div>
				</div>
			</div>
		);
	};

	it( 'will attach dropzone to outer wrapper', () => {
		const { rerender } = render( <ComponentWithWrapperDropZone /> );
		// Ensure `useEffect` has run.
		rerender( <ComponentWithWrapperDropZone /> );

		expect( screen.getByRole( 'main' ) ).toHaveAttribute(
			'data-is-drop-zone'
		);
	} );

	it( 'will attach dropzone to element with dropZoneRef attached', () => {
		const { rerender } = render( <ComponentWithoutWrapperDropZone /> );
		// Ensure `useEffect` has run.
		rerender( <ComponentWithoutWrapperDropZone /> );

		expect( screen.getByRole( 'region' ) ).toHaveAttribute(
			'data-is-drop-zone'
		);
	} );

	const ComponentWithDragCallbacks = ( {
		onDragStart,
		onDragEnd,
	}: {
		onDragStart: () => void;
		onDragEnd: () => void;
	} ) => {
		const dropZoneRef = useDropZone( { onDragStart, onDragEnd } );

		return (
			<div role="main">
				<div role="region" ref={ dropZoneRef }>
					<div>Drop Zone</div>
				</div>
			</div>
		);
	};

	function renderWithDragCallbacks( container?: HTMLElement ) {
		const onDragStart = vi.fn();
		const onDragEnd = vi.fn();
		const { rerender } = render(
			<ComponentWithDragCallbacks
				onDragStart={ onDragStart }
				onDragEnd={ onDragEnd }
			/>,
			{ container }
		);
		// Ensure `useEffect` has run.
		rerender(
			<ComponentWithDragCallbacks
				onDragStart={ onDragStart }
				onDragEnd={ onDragEnd }
			/>
		);
		return { onDragStart, onDragEnd };
	}

	it( 'starts a drag on the first dragover in the document, without a dragenter', () => {
		const { onDragStart } = renderWithDragCallbacks();

		fireEvent.dragOver( document.body );
		fireEvent.dragOver( document.body );

		expect( onDragStart ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'ends a drag that reaches the drop zone without a dragenter on the document', () => {
		const { onDragStart, onDragEnd } = renderWithDragCallbacks();

		fireEvent.dragOver( screen.getByRole( 'region' ) );
		expect( onDragStart ).toHaveBeenCalledTimes( 1 );

		fireEvent.dragEnd( document );
		expect( onDragEnd ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'ends an iframe drag once when a drop occurs in the parent document', () => {
		render( <iframe title="Drop zone frame" /> );
		const iframe =
			screen.getByTitle< HTMLIFrameElement >( 'Drop zone frame' );
		const iframeDocument = iframe.contentDocument!;
		const { onDragStart, onDragEnd } = renderWithDragCallbacks(
			iframeDocument.body
		);

		fireEvent.dragOver( iframeDocument.body );
		expect( onDragStart ).toHaveBeenCalledTimes( 1 );

		fireEvent.drop( document.body );
		expect( onDragEnd ).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining( { type: 'drop' } )
		);

		fireEvent.dragEnd( iframeDocument.body );
		expect( onDragEnd ).toHaveBeenCalledTimes( 1 );
	} );
} );
