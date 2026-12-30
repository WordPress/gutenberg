import type { BlockEditProps } from '@wordpress/blocks';
import type { StyledBlockAttributes } from '../utils/types';

export interface SeparatorAttributes extends StyledBlockAttributes {
	/**
	 * Opacity mode for the separator.
	 */
	opacity: string;

	/**
	 * HTML tag name for the separator element.
	 */
	tagName: 'hr' | 'div';
}

export interface DeprecatedSeparatorAttributes extends Omit<
	SeparatorAttributes,
	'opacity' | 'tagName'
> {
	color?: string;
	customColor?: string;
	opacity?: string;
	tagName?: 'hr' | 'div';
}

export interface HtmlElementControlProps {
	tagName?: 'hr' | 'div';
	setAttributes: BlockEditProps< SeparatorAttributes >[ 'setAttributes' ];
}
