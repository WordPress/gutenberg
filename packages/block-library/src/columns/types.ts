import type { StyledBlockAttributes } from '../utils/types';

export interface ColumnsAttributes extends StyledBlockAttributes {
	/**
	 * Vertical alignment applied to the block and to every child Column block.
	 */
	verticalAlignment?: string;
	/**
	 * Whether the columns stack on small viewports. Defaults to `true`.
	 */
	isStackedOnMobile: boolean;
	/**
	 * Template lock applied to the inner blocks, one of `all`, `insert`, `contentOnly` or `false`.
	 */
	templateLock?: 'all' | 'insert' | 'contentOnly' | false;
}
