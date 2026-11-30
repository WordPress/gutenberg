import type { BlockVariation } from '@wordpress/blocks';
import type { StyledBlockAttributes } from '../utils/types';

export interface GroupAttributes extends StyledBlockAttributes {
	/**
	 * HTML tag name for the container element.
	 */
	tagName: string;

	/**
	 * Template locking mode for the container.
	 */
	templateLock?: 'all' | 'insert' | 'contentOnly' | false;
}

export interface DeprecatedGroupAttributes extends Partial< GroupAttributes > {
	customTextColor?: string;
	customBackgroundColor?: string;
	textColor?: string;
	backgroundColor?: string;
	layout?: {
		type?: string;
		inherit?: boolean;
		contentSize?: string;
		[ key: string ]: unknown;
	};
}

export interface GroupEditControlsProps {
	tagName: string;
	onSelectTagName: ( value?: string ) => void;
	clientId: string;
}

export interface ShouldShowPlaceholderProps {
	attributes?: {
		style?: unknown;
		backgroundColor?: string;
		textColor?: string;
		fontSize?: string;
	};
	usedLayoutType?: string;
	hasInnerBlocks?: boolean;
}

export interface GroupPlaceHolderProps {
	name: string;
	onSelect: ( variation: BlockVariation< GroupAttributes > ) => void;
}

export interface GroupLayout {
	type?: string;
	isManualPlacement?: boolean;
	columnCount?: number;
	minimumColumnWidth?: string;
	rowCount?: number;
	[ key: string ]: unknown;
}
