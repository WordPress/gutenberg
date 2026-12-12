import type { RichTextData } from '@wordpress/rich-text';

export interface ParagraphStyle {
	typography?: {
		textAlign?: string;
		fontSize?: string | number;
	};
	color?: {
		text?: string;
		background?: string;
	};
	[ key: string ]: unknown;
}

export type ParagraphAttributes = {
	content?: string | RichTextData;
	dropCap?: boolean;
	placeholder?: string;
	direction?: 'ltr' | 'rtl' | 'auto';
	style?: ParagraphStyle;
	align?: string;
	metadata?: {
		name?: string;
	};
};

export interface ParagraphRTLControlProps {
	direction?: 'ltr' | 'rtl' | 'auto';
	setDirection: ( direction?: 'ltr' ) => void;
}

export interface DropCapControlProps {
	clientId: string;
	attributes: ParagraphAttributes;
	setAttributes: ( attrs: Partial< ParagraphAttributes > ) => void;
	name: string;
}

export type DeprecatedParagraphAttributes = Omit<
	ParagraphAttributes,
	'content'
> & {
	content?: string;
	textColor?: string;
	backgroundColor?: string;
	fontSize?: string | number;
	customTextColor?: string;
	customBackgroundColor?: string;
	customFontSize?: number;
	width?: string;
	className?: string;
};

export interface UseOnEnterProps {
	clientId: string;
	content?: string;
}
