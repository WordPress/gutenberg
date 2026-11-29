import type { Block } from '@wordpress/blocks';

export interface TermTemplateAttributes extends Record< string, unknown > {
	layout?: {
		type?: string;
		columnCount?: number;
		[ key: string ]: unknown;
	};
}

export interface TermTemplateBlockContext {
	termQuery?: {
		taxonomy?: string;
		order?: string;
		orderBy?: string;
		hideEmpty?: boolean;
		showNested?: boolean;
		perPage?: number;
		include?: number[];
	};
}

export interface TermTemplateInnerBlocksProps {
	classList: string;
}

export interface TermTemplateBlockPreviewProps {
	blocks: Block[];
	blockContextId: number;
	classList: string;
	isHidden: boolean;
	setActiveBlockContextId: ( id: number ) => void;
}
