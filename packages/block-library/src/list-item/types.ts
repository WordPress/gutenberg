import type { RichTextData } from '@wordpress/rich-text';

export interface ListItemAttributes {
	placeholder?: string;
	content?: string | RichTextData;
	metadata?: {
		name?: string;
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface ListItemBlockEditorSelect {
	getPreviousBlockClientId: ( clientId: string ) => string | null;
	getBlockRootClientId: ( clientId: string ) => string | null;
	getBlockName: ( clientId: string ) => string | null;
}

export interface IndentUIProps {
	clientId: string;
}
