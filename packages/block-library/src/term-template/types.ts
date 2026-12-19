import type { Block } from '@wordpress/blocks';

export interface TermTemplateAttributes extends Record< string, unknown > {
	/**
	 * Layout settings.
	 */
	layout?: {
		type?: string;
		columnCount?: number;
		[ key: string ]: unknown;
	};
}

export interface TermTemplateBlockContext {
	/**
	 * Query provided by the Terms Query block.
	 */
	termQuery?: {
		/**
		 * Taxonomy to list terms from.
		 */
		taxonomy?: string;
		/**
		 * Sort direction.
		 */
		order?: string;
		/**
		 * Field to sort by.
		 */
		orderBy?: string;
		/**
		 * Whether to hide terms without posts.
		 */
		hideEmpty?: boolean;
		/**
		 * Whether to show nested terms.
		 */
		showNested?: boolean;
		/**
		 * Number of terms to show.
		 */
		perPage?: number;
		/**
		 * IDs of the terms to show.
		 */
		include?: number[];
		/**
		 * Whether to show the terms of the current taxonomy archive.
		 */
		inherit?: boolean;
		/**
		 * Extra query args added by extenders, passed to the REST API in the editor.
		 */
		[ key: string ]: unknown;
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
