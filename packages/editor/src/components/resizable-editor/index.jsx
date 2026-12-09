import clsx from 'clsx';
import { useDispatch } from '@wordpress/data';
import { useRef, useCallback, useState, useEffect } from '@wordpress/element';
import {
	ResizableBox,
	__unstableMotion as motion,
} from '@wordpress/components';
import { useReducedMotion, useResizeObserver } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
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
 * The widest the canvas can be: the space inside its container's padding.
 *
 * @param {HTMLElement} element The canvas.
 * @return {number} The width in pixels, or 0 without a container.
 */
function getMaxWidth( element ) {
	const container = element?.parentElement;
	if ( ! container ) {
		return 0;
	}
	const { paddingLeft, paddingRight } =
		container.ownerDocument.defaultView.getComputedStyle( container );
	return (
		container.clientWidth -
		parseFloat( paddingLeft ) -
		parseFloat( paddingRight )
	);
}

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

// The narrowest the canvas can be, in pixels.
const MIN_WIDTH = 300;

// How long the width stays shown after resizing stops, in milliseconds.
const WIDTH_LINGER = 1000;

/**
 * The canvas, resizable from its sides.
 *
 * @param {Object}          props                Component props.
 * @param {string}          [props.className]    More classes.
 * @param {boolean}         props.enableResizing Whether it has resize handles.
 * @param {string}          [props.width]        Its width.
 * @param {string|number}   [props.height]       Its height.
 * @param {boolean}         [props.showWidth]    Whether to show its width over
 *                                               its top edge while it's resized.
 * @param {React.ReactNode} props.children       The canvas.
 */
function ResizableEditor( {
	className,
	enableResizing,
	width = '100%',
	height = '100%',
	showWidth = false,
	children,
} ) {
	const [ isResizing, setIsResizing ] = useState( false );
	const resizableRef = useRef();

	/*
	 * The width shown while resizing, by pointer or keyboard. It lingers a
	 * moment after resizing stops, so the final width can be read.
	 */
	const [ shownWidth, setShownWidth ] = useState( null );
	const [ isWidthShown, setIsWidthShown ] = useState( false );
	/*
	 * Where the canvas's content starts. A template part or pattern sits in
	 * the middle of its canvas, so the width goes on its top edge, not the
	 * canvas's. The canvas's padding and height animate as it's resized, so
	 * the width follows the content for as long as it's shown.
	 */
	const [ widthTop, setWidthTop ] = useState( 0 );
	useEffect( () => {
		if ( ! isWidthShown ) {
			return;
		}
		let frame;
		const measure = () => {
			const box = resizableRef.current;
			const iframe = box?.querySelector( 'iframe' );
			const body = iframe?.contentDocument?.body;
			const top =
				box && iframe && body
					? iframe.getBoundingClientRect().top -
						box.getBoundingClientRect().top +
						body.getBoundingClientRect().top
					: 0;
			setWidthTop( Math.max( 0, Math.round( top ) ) );
			frame = window.requestAnimationFrame( measure );
		};
		measure();
		return () => window.cancelAnimationFrame( frame );
	}, [ isWidthShown ] );
	const hideWidthTimeoutRef = useRef();
	const showWidthOf = useCallback(
		( value, linger = true ) => {
			if ( ! showWidth ) {
				return;
			}
			clearTimeout( hideWidthTimeoutRef.current );
			setShownWidth( Math.round( value ) );
			setIsWidthShown( true );
			if ( linger ) {
				hideWidthTimeoutRef.current = setTimeout(
					() => setIsWidthShown( false ),
					WIDTH_LINGER
				);
			}
		},
		[ showWidth ]
	);
	useEffect( () => () => clearTimeout( hideWidthTimeoutRef.current ), [] );
	const disableMotion = useReducedMotion();
	const { setCanvasWidth, setPhysicalCanvasWidth } = unlock(
		useDispatch( editorStore )
	);
	/*
	 * The canvas's width and the most it can be, for the handles to announce
	 * as their value.
	 */
	const [ measuredWidth, setMeasuredWidth ] = useState();
	const [ maxWidth, setMaxWidth ] = useState();
	const measuredRef = useResizeObserver( ( entries ) => {
		const { target, contentRect } = entries[ 0 ];
		setPhysicalCanvasWidth( contentRect.width );
		setMeasuredWidth( Math.round( target.offsetWidth ) );
		setMaxWidth( Math.round( getMaxWidth( target ) ) );
	} );
	useEffect(
		() => () => setPhysicalCanvasWidth( undefined ),
		[ setPhysicalCanvasWidth ]
	);

	const resizeWidthBy = useCallback(
		( deltaPixels ) => {
			if ( resizableRef.current ) {
				// A keyboard step returns to the full width only once it
				// reaches it, or it could never leave it.
				const _isAtMaxWidth = isAtMaxWidth(
					resizableRef.current.offsetWidth + deltaPixels,
					getMaxWidth( resizableRef.current )
				);
				setCanvasWidth(
					_isAtMaxWidth
						? undefined
						: resizableRef.current.offsetWidth + deltaPixels
				);
				showWidthOf(
					_isAtMaxWidth
						? getMaxWidth( resizableRef.current )
						: resizableRef.current.offsetWidth + deltaPixels
				);
			}
		},
		[ setCanvasWidth, showWidthOf ]
	);

	const updateCanvasWidth = useCallback(
		( element, isResizeEnd ) => {
			const currentWidth = element.offsetWidth;
			const containerWidth = getMaxWidth( element );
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
			onResizeStart={ ( event, direction, element ) => {
				setIsResizing( true );
				showWidthOf( element.offsetWidth, false );
			} }
			onResize={ ( event, direction, element ) => {
				updateCanvasWidth( element );
				showWidthOf( element.offsetWidth, false );
			} }
			onResizeStop={ ( event, direction, element ) => {
				updateCanvasWidth( element, true );
				setIsResizing( false );
				showWidthOf( element.offsetWidth );
			} }
			minWidth={ MIN_WIDTH }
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
						width={ measuredWidth }
						minWidth={ MIN_WIDTH }
						maxWidth={ maxWidth }
					/>
				),
				right: (
					<ResizeHandle
						direction="right"
						resizeWidthBy={ resizeWidthBy }
						width={ measuredWidth }
						minWidth={ MIN_WIDTH }
						maxWidth={ maxWidth }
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
			{ showWidth && shownWidth !== null && (
				<div
					className={ clsx( 'editor-resizable-editor__width', {
						'is-shown': isWidthShown,
					} ) }
					style={ { top: widthTop } }
					aria-hidden="true"
				>
					{ sprintf(
						/* translators: %d: The canvas's width in pixels. */
						__( '%dpx' ),
						shownWidth
					) }
				</div>
			) }
		</ResizableBox>
	);
}

export default ResizableEditor;
