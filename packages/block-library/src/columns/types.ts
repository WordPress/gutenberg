import type { BlockEditProps } from '@wordpress/blocks';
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

export interface DeprecatedColumnsAttributes extends Omit<
	ColumnsAttributes,
	'isStackedOnMobile'
> {
	isStackedOnMobile?: boolean;
	columns?: number;
	customTextColor?: string;
	customBackgroundColor?: string;
	textColor?: string;
	backgroundColor?: string;
}

export interface ColumnInspectorControlsProps {
	clientId: string;
	setAttributes: BlockEditProps< ColumnsAttributes >[ 'setAttributes' ];
	isStackedOnMobile: boolean;
}

export interface ColumnsEditContainerProps {
	attributes: ColumnsAttributes;
	setAttributes: BlockEditProps< ColumnsAttributes >[ 'setAttributes' ];
	clientId: string;
}

export interface ColumnsPlaceholderProps {
	clientId: string;
	name: string;
	setAttributes: BlockEditProps< ColumnsAttributes >[ 'setAttributes' ];
}

export interface GroupLayoutAttributes {
	type?: string;
	columnCount?: number;
	verticalAlignment?: string;
	orientation?: string;
}

export interface GroupBlockAttributes extends Record< string, unknown > {
	layout?: GroupLayoutAttributes;
}

export interface MediaTextBlockAttributes extends Record< string, unknown > {
	align?: string;
	backgroundColor?: string;
	textColor?: string;
	style?: Record< string, unknown >;
	mediaAlt?: string;
	mediaId?: number;
	mediaPosition?: string;
	mediaSizeSlug?: string;
	mediaType?: string;
	mediaUrl?: string;
	mediaWidth: number;
	verticalAlignment?: string;
	href?: string;
	linkClass?: string;
	linkDestination?: string;
	linkTarget?: string;
	rel?: string;
}
