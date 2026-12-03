/**
 * The inline section picker, opened in place between two sections: the
 * sections are pushed apart to open a gap as tall as the picker, and the
 * picker sits in that gap, as wide as the canvas.
 *
 * The gap is a margin on the section before it, or on the section after it
 * when it opens at the top, so the canvas lays out around it as it would
 * around a real section. The picker itself is a popover over the gap, outside
 * the canvas, so the canvas's own styles never reach it.
 *
 * Behind the "Inline section picker" experiment.
 */
import type { RefObject } from 'react';
import { Popover as WCPopover } from '@wordpress/components';
import { useMergeRefs, useRefEffect } from '@wordpress/compose';
import { useMemo, useState } from '@wordpress/element';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import usePopoverScroll from '../block-popover/use-popover-scroll';
import { useStyleOverride } from '../../hooks/utils';
import ZoomOutModeSectionPicker from './zoom-out-mode-section-picker';

// Space between the picker and the sections either side of it, on screen.
const GAP = 16;
// The picker's height until it has been measured.
const ESTIMATED_HEIGHT = 440;

export interface InlineSectionPickerProps {
	/** The section root, where the section goes. */
	rootClientId: string | null | undefined;
	/** Index among the section root's blocks. */
	insertionIndex: number;
	/** The section before the gap, if any. */
	previousClientId?: string;
	/** The section after the gap, if any. */
	nextClientId?: string;
	/** Called to close without adding. */
	onClose: () => void;
	/** Called to open the inserter's patterns tab instead. */
	onViewAll: () => void;
	/** The editor content, to scroll through the picker. */
	contentRef?: RefObject< HTMLElement | null >;
}

/**
 * The canvas's left edge and width, in the coordinates of the document the
 * blocks are in. In an iframe that is the whole frame; otherwise it is the
 * editor's styles wrapper.
 *
 * @param element A block in the canvas.
 * @return The left edge and the width.
 */
function getCanvasBounds( element: Element ) {
	const { ownerDocument } = element;
	if ( ownerDocument.defaultView?.frameElement ) {
		return { left: 0, width: ownerDocument.documentElement.clientWidth };
	}
	const wrapper = element.closest( '.editor-styles-wrapper' ) ?? element;
	const { left, width } = wrapper.getBoundingClientRect();
	return { left, width };
}

/**
 * How much smaller the canvas is drawn than it's laid out, as it is when
 * zoomed out.
 *
 * @param element A block in the canvas.
 * @return The scale, 1 when it isn't scaled.
 */
function getCanvasScale( element: Element ) {
	const { offsetHeight } = element as HTMLElement;
	const scale = offsetHeight
		? element.getBoundingClientRect().height / offsetHeight
		: 1;
	return scale > 0 ? scale : 1;
}

export default function InlineSectionPicker( {
	rootClientId,
	insertionIndex,
	previousClientId,
	nextClientId,
	onClose,
	onViewAll,
	contentRef,
}: InlineSectionPickerProps ) {
	// An absent neighbour has no element.
	const previousElement = useBlockElement( previousClientId as string );
	const nextElement = useBlockElement( nextClientId as string );
	const neighbour = previousElement || nextElement;
	const [ height, setHeight ] = useState( ESTIMATED_HEIGHT );

	const measureRef = useRefEffect< HTMLDivElement >( ( node ) => {
		const observer = new window.ResizeObserver( () =>
			setHeight( node.offsetHeight )
		);
		observer.observe( node );
		return () => observer.disconnect();
	}, [] );
	const scrollRef = usePopoverScroll( contentRef );
	const ref = useMergeRefs( [ measureRef, scrollRef ] );

	// The gap is laid out in the canvas, which may be drawn scaled down.
	const scale = neighbour ? getCanvasScale( neighbour ) : 1;
	const margin = Math.ceil( ( height + GAP * 2 ) / scale );
	let css: string | undefined;
	if ( previousElement ) {
		css = `[data-block="${ previousClientId }"] { margin-block-end: ${ margin }px !important; }`;
	} else if ( nextElement ) {
		css = `[data-block="${ nextClientId }"] { margin-block-start: ${ margin }px !important; }`;
	}
	useStyleOverride( { css } );

	// The edge of the section the gap opens from: the bottom of the one
	// before it, or the top of the one after it.
	const anchor = useMemo( () => {
		if ( ! neighbour ) {
			return undefined;
		}
		return {
			contextElement: neighbour,
			getBoundingClientRect() {
				const rect = neighbour.getBoundingClientRect();
				const canvas = getCanvasBounds( neighbour );
				return new window.DOMRect(
					canvas.left,
					previousElement ? rect.bottom : rect.top,
					canvas.width,
					0
				);
			},
		};
	}, [ neighbour, previousElement ] );

	if ( ! anchor || ! neighbour ) {
		return null;
	}

	const { width } = getCanvasBounds( neighbour );

	return (
		<WCPopover
			anchor={ anchor }
			animate={ false }
			className="block-editor-inline-section-picker__popover"
			flip={ false }
			focusOnMount="firstElement"
			offset={ GAP }
			onClose={ onClose }
			placement={ previousElement ? 'bottom' : 'top' }
			resize={ false }
			shift={ false }
			variant="unstyled"
		>
			<div
				className="block-editor-inline-section-picker"
				ref={ ref }
				style={ { width } }
			>
				<ZoomOutModeSectionPicker
					insertionIndex={ insertionIndex }
					onClose={ onClose }
					onViewAll={ onViewAll }
					rootClientId={ rootClientId }
				/>
			</div>
		</WCPopover>
	);
}
