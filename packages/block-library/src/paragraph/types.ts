import type { RichTextData } from '@wordpress/rich-text';

export interface DropCapOptions {
	preset?: 'small' | 'large' | 'raised' | 'hanging';
	color?: string;
	backgroundColor?: string;
	borderRadius?: number;
}

export interface ParagraphStyle {
	spacing?: Record<
		string,
		| string
		| number
		| undefined
		| Record< string, string | number | undefined >
	>;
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
	dropCapOptions?: DropCapOptions;
	placeholder?: string;
	direction?: 'ltr' | 'rtl';
	style?: ParagraphStyle;
	align?: string;
	metadata?: {
		name?: string;
	};
};

export interface ParagraphRTLControlProps {
	direction?: 'ltr' | 'rtl';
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
