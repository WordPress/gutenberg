import clsx from 'clsx';
import { useState } from '@wordpress/element';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';
import type { ResizableCoverPopoverProps } from '../types';

const RESIZABLE_BOX_ENABLE_OPTION = {
	top: false,
	right: false,
	bottom: true,
	left: false,
	topRight: false,
	bottomRight: false,
	bottomLeft: false,
	topLeft: false,
};

const { ResizableBoxPopover } = unlock( blockEditorPrivateApis );

export default function ResizableCoverPopover( {
	className,
	height,
	minHeight,
	onResize,
	onResizeStart,
	onResizeStop,
	showHandle,
	size,
	width,
	...props
}: ResizableCoverPopoverProps ) {
	const [ isResizing, setIsResizing ] = useState( false );

	const resizableBoxProps = {
		className: clsx( className, { 'is-resizing': isResizing } ),
		enable: RESIZABLE_BOX_ENABLE_OPTION,
		onResizeStart: (
			_event: unknown,
			_direction: unknown,
			elt: HTMLElement
		) => {
			onResizeStart( elt.clientHeight );
			onResize( elt.clientHeight );
		},
		onResize: (
			_event: unknown,
			_direction: unknown,
			elt: HTMLElement
		) => {
			onResize( elt.clientHeight );
			if ( ! isResizing ) {
				setIsResizing( true );
			}
		},
		onResizeStop: (
			_event: unknown,
			_direction: unknown,
			elt: HTMLElement
		) => {
			onResizeStop( elt.clientHeight );
			setIsResizing( false );
		},
		showHandle,
		size,
		__experimentalShowTooltip: true,
		__experimentalTooltipProps: {
			axis: 'y',
			position: 'bottom',
			isVisible: isResizing,
		},
	};

	return (
		<ResizableBoxPopover
			className="block-library-cover__resizable-box-popover"
			resizableBoxProps={ resizableBoxProps }
			{ ...props }
		/>
	);
}
