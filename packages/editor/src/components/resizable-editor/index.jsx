import clsx from 'clsx';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useRef, useCallback, useState, useEffect } from '@wordpress/element';
import {
	ResizableBox,
	__unstableMotion as motion,
} from '@wordpress/components';
import { useReducedMotion, useResizeObserver } from '@wordpress/compose';
import ResizeHandle from './resize-handle';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { getDeviceTypeByCanvasWidth } from '../../utils/device-type';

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
 * @param {number} currentWidth   - The current width of the editor.
 * @param {number} containerWidth - The width of the container.
 * @param {number} tolerance      - The tolerance for the max width in pixels.
 * @return {boolean} - True if the current width is at the max width, false otherwise.
 */
function isAtMaxWidth( currentWidth, containerWidth, tolerance = 0 ) {
	return containerWidth > 0 && currentWidth >= containerWidth - tolerance;
}

function ResizableEditor( {
	className,
	enableResizing,
	width = '100%',
	height = '100%',
	getHeightForWidth,
	children,
} ) {
	const [ isResizing, setIsResizing ] = useState( false );
	// The height that follows the pointer while resizing, without waiting
	// for the canvas width to be written to the store.
	const [ resizingHeight, setResizingHeight ] = useState();
	const viewportSettings = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings().__experimentalFeatures
				?.viewport,
		[]
	);
	const resizeStartWidthRef = useRef( 0 );
	const resizeDeviceTypeRef = useRef();
	const disableMotion = useReducedMotion();
	const { setCanvasWidth, setPhysicalCanvasSize, setIsResizingCanvas } =
		unlock( useDispatch( editorStore ) );
	const isResizingRef = useRef( false );
	const physicalWidthRef = useRef();
	const measuredRef = useResizeObserver( ( entries ) => {
		const { width: measuredWidth, height: measuredHeight } =
			entries[ 0 ].contentRect;
		// While resizing, `onResize` reports the size once per pointer move.
		// Otherwise, only report width changes, so that a canvas whose height
		// follows its content doesn't update the store as it grows.
		if (
			isResizingRef.current ||
			measuredWidth === physicalWidthRef.current
		) {
			return;
		}
		physicalWidthRef.current = measuredWidth;
		setPhysicalCanvasSize( {
			width: measuredWidth,
			height: measuredHeight,
		} );
	} );
	useEffect(
		() => () => {
			setPhysicalCanvasSize( undefined );
			setIsResizingCanvas( false );
		},
		[ setPhysicalCanvasSize, setIsResizingCanvas ]
	);

	const resizableRef = useRef();
	const resizeWidthBy = useCallback(
		( deltaPixels ) => {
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
		( element, isResizeEnd ) => {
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

	const currentHeight =
		isResizing && resizingHeight !== undefined ? resizingHeight : height;

	return (
		<ResizableBox
			as={ motion.div }
			initial={ false }
			animate={ { height: currentHeight } }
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
				height: currentHeight,
			} }
			onResizeStart={ ( event, direction, element ) => {
				// Measure once here, so that resizing does not force a layout
				// on every pointer move.
				resizeStartWidthRef.current = element.offsetWidth;
				resizeDeviceTypeRef.current = getDeviceTypeByCanvasWidth(
					element.offsetWidth,
					viewportSettings
				);
				isResizingRef.current = true;
				setIsResizing( true );
				setIsResizingCanvas( true );
			} }
			onResize={ ( event, direction, element, delta ) => {
				const currentWidth = resizeStartWidthRef.current + delta.width;
				const nextHeight = getHeightForWidth?.( currentWidth );
				if ( nextHeight !== undefined ) {
					setResizingHeight( nextHeight );
				}
				setPhysicalCanvasSize( {
					width: currentWidth,
					height: nextHeight,
				} );
				// Writing the canvas width to the store re-renders the editor,
				// so only do it when the device type changes. The preview
				// icon and the viewport style state then follow breakpoints
				// while resizing.
				const deviceType = getDeviceTypeByCanvasWidth(
					currentWidth,
					viewportSettings
				);
				// Also write it on the first move from an unconstrained canvas,
				// so the editor switches to a width-constrained canvas.
				if (
					deviceType !== resizeDeviceTypeRef.current ||
					width === '100%'
				) {
					resizeDeviceTypeRef.current = deviceType;
					setCanvasWidth( currentWidth );
				}
			} }
			onResizeStop={ ( event, direction, element ) => {
				updateCanvasWidth( element, true );
				isResizingRef.current = false;
				// Let the resize observer report the next measured size.
				physicalWidthRef.current = undefined;
				setIsResizingCanvas( false );
				setIsResizing( false );
				setResizingHeight( undefined );
			} }
			minWidth={ 300 }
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
