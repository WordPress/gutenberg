import { __, sprintf } from '@wordpress/i18n';
import { LEFT, RIGHT } from '@wordpress/keycodes';
import { __unstableMotion as motion } from '@wordpress/components';
import { Tooltip, VisuallyHidden } from '@wordpress/ui';

const DELTA_DISTANCE = 20; // The distance to resize per keydown in pixels.

/**
 * A handle on a side of the canvas, which drags or arrow keys resize.
 *
 * @param {Object}                  props               Component props.
 * @param {string}                  props.direction     The side it's on: `left` or `right`.
 * @param {(delta: number) => void} props.resizeWidthBy Resizes the canvas by a number of pixels.
 * @param {number}                  [props.width]       The canvas's width in pixels, which the
 *                                                      handle announces as its value.
 * @param {number}                  [props.minWidth]    The narrowest the canvas can be.
 * @param {number}                  [props.maxWidth]    The widest the canvas can be.
 */
export default function ResizeHandle( {
	direction,
	resizeWidthBy,
	width,
	minWidth,
	maxWidth,
} ) {
	function handleKeyDown( event ) {
		const { keyCode } = event;

		if ( keyCode !== LEFT && keyCode !== RIGHT ) {
			return;
		}
		event.preventDefault();

		if (
			( direction === 'left' && keyCode === LEFT ) ||
			( direction === 'right' && keyCode === RIGHT )
		) {
			resizeWidthBy( DELTA_DISTANCE );
		} else if (
			( direction === 'left' && keyCode === RIGHT ) ||
			( direction === 'right' && keyCode === LEFT )
		) {
			resizeWidthBy( -DELTA_DISTANCE );
		}
	}

	const resizeHandleVariants = {
		active: {
			opacity: 1,
			scaleY: 1.3,
		},
	};

	const resizableHandleHelpId = `resizable-editor__resize-help-${ direction }`;

	return (
		<>
			<Tooltip.Root>
				<Tooltip.Trigger
					render={
						<motion.button
							className={ `editor-resizable-editor__resize-handle is-${ direction }` }
							aria-label={ __( 'Drag to resize' ) }
							aria-describedby={ resizableHandleHelpId }
							onKeyDown={ handleKeyDown }
							variants={ resizeHandleVariants }
							whileFocus="active"
							whileHover="active"
							whileTap="active"
							key="handle"
							role="separator"
							aria-orientation="vertical"
							aria-valuenow={ width }
							aria-valuemin={ width ? minWidth : undefined }
							aria-valuemax={
								width && maxWidth
									? Math.max( maxWidth, width )
									: undefined
							}
							aria-valuetext={
								width
									? sprintf(
											/* translators: %d: The canvas's width in pixels. */
											__( '%d pixels wide' ),
											width
										)
									: undefined
							}
						/>
					}
				/>
				<Tooltip.Popup>{ __( 'Drag to resize' ) }</Tooltip.Popup>
			</Tooltip.Root>
			<VisuallyHidden id={ resizableHandleHelpId }>
				{ __( 'Use left and right arrow keys to resize the canvas.' ) }
			</VisuallyHidden>
		</>
	);
}
