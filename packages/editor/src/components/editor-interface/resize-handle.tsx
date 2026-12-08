import type { KeyboardEvent, PointerEvent } from 'react';
import clsx from 'clsx';
import { useRef, useState } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';

const KEYBOARD_STEP = 16;

interface ResizeHandleProps {
	/**
	 * The column's edge the handle sits on, in reading order: `end` for a
	 * column at the start, which grows as the handle moves away from it.
	 */
	edge: 'start' | 'end';
	width: number;
	min: number;
	max: number;
	defaultWidth: number;
	label: string;
	onChange: ( width: number ) => void;
	onChangeEnd: ( width: number ) => void;
}

const clamp = ( value: number, min: number, max: number ) =>
	Math.min( max, Math.max( min, value ) );

/**
 * A handle on a column's edge that changes its width, by dragging or with
 * the arrow keys. Double-clicking it resets the width.
 *
 * @param props              Component props.
 * @param props.edge         The edge it sits on: `end` for the left column.
 * @param props.width        The column's width.
 * @param props.min          The narrowest the column can be.
 * @param props.max          The widest the column can be.
 * @param props.defaultWidth The width double-clicking resets to.
 * @param props.label        What the handle resizes, for assistive tech.
 * @param props.onChange     Called with each new width while resizing.
 * @param props.onChangeEnd  Called with the width when resizing ends.
 */
export default function ResizeHandle( {
	edge,
	width,
	min,
	max,
	defaultWidth,
	label,
	onChange,
	onChangeEnd,
}: ResizeHandleProps ) {
	const [ isResizing, setIsResizing ] = useState( false );
	const startRef = useRef( { x: 0, width } );
	const lastWidthRef = useRef( width );
	// Moving towards the end of the line widens a column at the start.
	const direction = ( edge === 'end' ? 1 : -1 ) * ( isRTL() ? -1 : 1 );

	const update = ( next: number ) => {
		const clamped = clamp( Math.round( next ), min, max );
		lastWidthRef.current = clamped;
		onChange( clamped );
		return clamped;
	};

	const onPointerDown = ( event: PointerEvent< HTMLDivElement > ) => {
		if ( event.button !== 0 ) {
			return;
		}
		event.preventDefault();
		// Keep receiving the pointer's moves, even over the canvas's iframe.
		event.currentTarget.setPointerCapture( event.pointerId );
		startRef.current = { x: event.clientX, width };
		lastWidthRef.current = width;
		setIsResizing( true );
	};

	const onPointerMove = ( event: PointerEvent< HTMLDivElement > ) => {
		if ( ! isResizing ) {
			return;
		}
		update(
			startRef.current.width +
				( event.clientX - startRef.current.x ) * direction
		);
	};

	const onPointerUp = ( event: PointerEvent< HTMLDivElement > ) => {
		if ( ! isResizing ) {
			return;
		}
		event.currentTarget.releasePointerCapture( event.pointerId );
		setIsResizing( false );
		onChangeEnd( lastWidthRef.current );
	};

	const onKeyDown = ( event: KeyboardEvent< HTMLDivElement > ) => {
		const keys: Record< string, number > = {
			ArrowLeft: -KEYBOARD_STEP,
			ArrowRight: KEYBOARD_STEP,
		};
		let next: number | undefined;
		if ( event.key in keys ) {
			next = width + keys[ event.key ] * direction;
		} else if ( event.key === 'Home' ) {
			next = min;
		} else if ( event.key === 'End' ) {
			next = max;
		}
		if ( next === undefined ) {
			return;
		}
		event.preventDefault();
		onChangeEnd( update( next ) );
	};

	return (
		// A focusable separator is a widget, which moves with the keyboard.
		// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
		<div
			role="separator"
			aria-orientation="vertical"
			aria-label={ label }
			aria-valuenow={ width }
			aria-valuemin={ min }
			aria-valuemax={ max }
			tabIndex={ 0 }
			className={ clsx(
				'editor-resize-handle',
				`is-edge-${ edge }`,
				isResizing && 'is-resizing'
			) }
			onPointerDown={ onPointerDown }
			onPointerMove={ onPointerMove }
			onPointerUp={ onPointerUp }
			onPointerCancel={ onPointerUp }
			onDoubleClick={ () => onChangeEnd( update( defaultWidth ) ) }
			onKeyDown={ onKeyDown }
		/>
	);
}
