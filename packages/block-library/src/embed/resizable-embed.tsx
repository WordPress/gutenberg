import { ResizableBox } from '@wordpress/components';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import type { ResizableEmbedProps } from './types';

const DEFAULT_MIN_WIDTH = 120;

/**
 * Returns the side handles to enable: the edges that move on resize.
 *
 * @param align      The block's alignment.
 * @param isCentered Whether the embed is centered.
 * @return The handles to enable.
 */
function getEnabledHandles( align: string | undefined, isCentered: boolean ) {
	if ( isCentered ) {
		return { left: true, right: true };
	}
	const showRight = isRTL() ? align === 'left' : align !== 'right';
	return { left: ! showRight, right: showRight };
}

/**
 * Wraps an embed preview with width-only resize handles.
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
			// Follows the block's width, which `onResize` sets.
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
			// A centered embed grows on both sides.
			resizeRatio={ isCentered ? 2 : 1 }
			onResizeStart={ ( _event, _direction, element ) => {
				toggleSelection( false );
				// The block's CSS width, which accounts for its box-sizing.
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
