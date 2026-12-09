import { ResizableBox } from '@wordpress/components';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import type { ResizableEmbedProps } from './types';

/**
 * The narrowest an embed can be resized to by default, in pixels.
 */
const DEFAULT_MIN_WIDTH = 120;

/**
 * Returns which side handles to show for an embed, so the handles sit on the
 * edges that move when the embed is resized.
 *
 * @param align      The block's alignment.
 * @param isCentered Whether the embed is centered in its container.
 * @return The handles to enable.
 */
function getEnabledHandles( align: string | undefined, isCentered: boolean ) {
	if ( isCentered ) {
		return { left: true, right: true };
	}

	// The start edge stays put, unless the embed is floated to the end.
	const isFloatedToEnd = align === ( isRTL() ? 'left' : 'right' );
	const showRight = isRTL() ? isFloatedToEnd : ! isFloatedToEnd;
	return { left: ! showRight, right: showRight };
}

/**
 * Wraps an embed preview with width-only resize handles. The height follows
 * the width through the embed's aspect ratio.
 */
export default function ResizableEmbed( {
	children,
	isEnabled,
	showHandles,
	isCentered,
	align,
	minWidth = DEFAULT_MIN_WIDTH,
	maxWidth,
	onResize,
	onResizeStop,
}: ResizableEmbedProps ) {
	const { toggleSelection } = useDispatch( blockEditorStore );
	const startWidthRef = useRef( 0 );

	if ( ! isEnabled ) {
		return children;
	}

	const getWidth = ( deltaWidth: number ) => {
		const width = startWidthRef.current + deltaWidth;
		return Math.round(
			Math.min( Math.max( width, minWidth ), maxWidth ?? Infinity )
		);
	};

	return (
		<ResizableBox
			// The block's width is set from `onResize`, and the box follows it.
			size={ { width: '100%', height: 'auto' } }
			enable={ {
				top: false,
				bottom: false,
				topRight: false,
				bottomRight: false,
				bottomLeft: false,
				topLeft: false,
				...( showHandles
					? getEnabledHandles( align, isCentered )
					: { left: false, right: false } ),
			} }
			showHandle={ showHandles }
			// A centered embed grows on both sides, so the edge only moves
			// half as far as the width changes.
			resizeRatio={ isCentered ? 2 : 1 }
			onResizeStart={ ( _event, _direction, element ) => {
				toggleSelection( false );
				// Start from the block's CSS width, so that padding and the
				// block's box-sizing are accounted for.
				const block = element.parentElement ?? element;
				startWidthRef.current = parseFloat(
					window.getComputedStyle( block ).width
				);
			} }
			onResize={ ( _event, _direction, _element, delta ) => {
				onResize( getWidth( delta.width ) );
			} }
			onResizeStop={ ( _event, _direction, _element, delta ) => {
				toggleSelection( true );
				onResizeStop( getWidth( delta.width ) );
			} }
		>
			{ children }
		</ResizableBox>
	);
}
