import type { Block, BlockEditProps } from '@wordpress/blocks';

export interface BlockAttributes extends Record< string, unknown > {
	ref?: number;
	content?: Record< string, unknown >;
	slots?: Record< string, string >;
}

export interface PatternRecord {
	blocks?: Block[];
	content?: string | ( () => string ) | { raw?: string };
}

export interface ReusableBlockEditProps extends BlockEditProps< BlockAttributes > {
	__unstableParentLayout?: { type?: string };
}

export interface ReusableBlockControlProps {
	recordId?: number;
	canOverrideBlocks?: boolean;
	hasContent: boolean;
	handleEditOriginal?: () => void;
	resetContent: () => void;
}

export interface LegacyContentEntry {
	values?: Record< string, unknown >;
}

export interface V2BlockAttributes extends Record< string, unknown > {
	ref?: number;
	content?: Record< string, LegacyContentEntry >;
}

export interface V1BlockAttributes extends BlockAttributes {
	overrides?: Record< string, unknown >;
}
