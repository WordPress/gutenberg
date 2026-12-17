import type { BlockEditProps } from '@wordpress/blocks';
import type { StyledBlockAttributes } from '../utils/types';

export interface ColumnAttributes extends StyledBlockAttributes {
	/**
	 * Vertical alignment of the column, one of `top`, `center`, `bottom` or `stretch`. Setting it resets the alignment on the parent Columns block.
	 */
	verticalAlignment?: string;
	/**
	 * Column width, used as its `flex-basis`. A number is treated as a percentage, for content saved before the attribute became a CSS length.
	 */
	width?: string | number;
	/**
	 * Template lock applied to the inner blocks, one of `all`, `insert`, `contentOnly` or `false`.
	 */
	templateLock?: 'all' | 'insert' | 'contentOnly' | false;
	/**
	 * Names of the blocks allowed as inner blocks, added by the `allowedBlocks` block support.
	 */
	allowedBlocks?: string[];
}

export interface V1ColumnAttributes extends Omit< ColumnAttributes, 'width' > {
	width?: number;
}

export interface ColumnInspectorControlsProps {
	clientId: string;
	width?: string | number;
	setAttributes: BlockEditProps< ColumnAttributes >[ 'setAttributes' ];
}
