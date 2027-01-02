import clsx from 'clsx';
import { useDispatch } from '@wordpress/data';
import { useRef, useCallback, useState, useEffect } from '@wordpress/element';
import type { ReactNode } from 'react';
import {
	ResizableBox,
	__unstableMotion as motion,
} from '@wordpress/components';
import { useReducedMotion, useResizeObserver } from '@wordpress/compose';
import ResizeHandle from './resize-handle';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

// Removes the inline styles in the drag handles.
const HANDLE_STYLES_OVERRIDE = {
	position: undefined,
	userSelect: undefined,
	cursor: undefined,
	width: undefined,
	height: undefined,
	top: undefined,
	right: undefined,
	bottom: undefined,
	left: undefined,
};

/**
 * Checks if the current width is at the max width.
 *
 * @param currentWidth   - The current width of the editor.
 * @param containerWidth - The width of the container.
 * @param tolerance      - The tolerance for the max width in pixels.
 * @return True if the current width is at the max width, false otherwise.
 */
function isAtMaxWidth(
	currentWidth: number,
	containerWidth: number,
	tolerance = 0
) {
	return containerWidth > 0 && currentWidth >= containerWidth - tolerance;
}

function ResizableEditor( {
	className,
	enableResizing,
	width = '100%',
	height = '100%',
	children,
}: {
	className?: string;
	enableResizing?: boolean;
	width?: string | number;
	height?: string | number;
	children?: ReactNode;
} ) {
	const [ isResizing, setIsResizing ] = useState( false );
	const disableMotion = useReducedMotion();
	const { setCanvasWidth, setPhysicalCanvasWidth } = unlock(
		useDispatch( editorStore )
	);
	const measuredRef = useResizeObserver( ( entries ) => {
		setPhysicalCanvasWidth( entries[ 0 ].contentRect.width );
	} );
	useEffect(
		() => () => setPhysicalCanvasWidth( undefined ),
		[ setPhysicalCanvasWidth ]
	);

	const resizableRef = useRef< HTMLElement | null | undefined >( undefined );
	const resizeWidthBy = useCallback(
		( deltaPixels: number ) => {
			if ( resizableRef.current ) {
				const _isAtMaxWidth = isAtMaxWidth(
					resizableRef.current.offsetWidth + deltaPixels,
					resizableRef.current.parentElement?.offsetWidth ?? 0,
					80
				);
				setCanvasWidth(
					_isAtMaxWidth
						? undefined
						: resizableRef.current.offsetWidth + deltaPixels
				);
			}
		},
		[ setCanvasWidth ]
	);

	const updateCanvasWidth = useCallback(
		( element: HTMLElement, isResizeEnd?: boolean ) => {
			const currentWidth = element.offsetWidth;
			const containerWidth = element.parentElement?.offsetWidth ?? 0;
			setCanvasWidth(
				isResizeEnd && isAtMaxWidth( currentWidth, containerWidth, 80 )
					? undefined
					: currentWidth
			);
		},
		[ setCanvasWidth ]
	);

	return (
		<ResizableBox
			as={ motion.div }
			// @ts-expect-error `ResizableBox` forwards motion props to `motion.div`.
			initial={ false }
			animate={ { height } }
			transition={ {
				type: 'tween',
				duration: isResizing || disableMotion ? 0 : 0.2,
				ease: 'easeOut',
			} }
			className={ clsx( 'editor-resizable-editor', className, {
				'is-resizable': enableResizing,
				'is-resizing': isResizing,
			} ) }
			ref={ ( api ) => {
				resizableRef.current = api?.resizable;
				measuredRef( api?.resizable );
			} }
			size={ {
				width,
				height,
			} }
			onResizeStart={ () => {
				setIsResizing( true );
			} }
			onResize={ ( event, direction, element ) => {
				updateCanvasWidth( element );
			} }
			onResizeStop={ ( event, direction, element ) => {
				updateCanvasWidth( element, true );
				setIsResizing( false );
			} }
			// Only limits resizing. Otherwise the editor fills its container, which
			// can be narrower, e.g. the site editor preview on a tablet.
			minWidth={ enableResizing ? 300 : undefined }
			maxWidth="100%"
			maxHeight="100%"
			enable={ {
				left: enableResizing,
				right: enableResizing,
			} }
			showHandle={ enableResizing }
			// The editor is centered horizontally, resizing it only
			// moves half the distance. Hence double the ratio to correctly
			// align the cursor to the resizer handle.
			resizeRatio={ 2 }
			handleComponent={ {
				left: (
					<ResizeHandle
						direction="left"
						resizeWidthBy={ resizeWidthBy }
					/>
				),
				right: (
					<ResizeHandle
						direction="right"
						resizeWidthBy={ resizeWidthBy }
					/>
				),
			} }
			handleClasses={ undefined }
			handleStyles={ {
				left: HANDLE_STYLES_OVERRIDE,
				right: HANDLE_STYLES_OVERRIDE,
			} }
		>
			{ children }
		</ResizableBox>
	);
}

export default ResizableEditor;
