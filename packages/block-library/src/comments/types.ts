import type { BlockEditProps } from '@wordpress/blocks';

export interface CommentsAttributes extends Record< string, unknown > {
	tagName: 'div' | 'section' | 'aside';
	legacy: boolean;
	textAlign?: string;
}

export interface CommentsContext {
	postType: string;
	postId: number;
}

export type CommentsEditProps = BlockEditProps< CommentsAttributes > & {
	context: CommentsContext;
};

export interface CommentsInspectorControlsProps {
	attributes: CommentsAttributes;
	setAttributes: BlockEditProps< CommentsAttributes >[ 'setAttributes' ];
	clientId?: string;
}

export interface CommentsLegacyProps {
	attributes: CommentsAttributes;
	setAttributes: BlockEditProps< CommentsAttributes >[ 'setAttributes' ];
	context: CommentsContext;
}

export interface PostCommentsPlaceholderProps {
	postType: string;
	postId: number;
}
