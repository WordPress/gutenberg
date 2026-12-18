import type { BlockEditProps } from '@wordpress/blocks';
import type { StyledBlockAttributes } from '../utils/types';

export interface SpacerAttributes extends StyledBlockAttributes {
	/**
	 * Height of the spacer block.
	 */
	height: string;

	/**
	 * Width of the spacer block when in a horizontal container.
	 */
	width?: string;
}

export interface DimensionInputProps {
	label: string;
	onChange: ( val?: string ) => void;
	isResizing: boolean;
	value?: string;
}

export interface SpacerControlsProps {
	clientId: string;
	setAttributes: BlockEditProps< SpacerAttributes >[ 'setAttributes' ];
	orientation?: string;
	height?: string;
	width?: string;
	isResizing: boolean;
}

export interface DeprecatedSpacerAttributes extends Omit<
	SpacerAttributes,
	'height' | 'width'
> {
	height?: number | string;
	width?: number | string;
}

export interface ResizableSpacerProps {
	orientation?: string;
	onResizeStart: ( nextVal: string ) => void;
	onResize: ( nextVal: string ) => void;
	onResizeStop: ( nextVal: string ) => void;
	isSelected: boolean;
	isResizing: boolean;
	setIsResizing: ( val: boolean ) => void;
	[ key: string ]: unknown;
}

export interface SpacerEditProps extends BlockEditProps< SpacerAttributes > {
	toggleSelection: ( val?: boolean ) => void;
	__unstableParentLayout?: {
		orientation?: string;
		type?: string;
		default?: { type?: string };
	};
}
