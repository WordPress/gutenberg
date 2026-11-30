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
