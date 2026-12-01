import type { BlockEditProps } from '@wordpress/blocks';
import type { RichTextData } from '@wordpress/rich-text';

export type HeadingTagName = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export type HeadingAttributes = {
	content?: string | RichTextData;
	level: number;
	levelOptions?: number[];
	placeholder?: string;
	anchor?: string | null;
	style?: {
		typography?: {
			textAlign?: string;
		};
		[ key: string ]: unknown;
	};
	metadata?: {
		name?: string;
	};
};

export type DeprecatedHeadingAttributes = Partial< HeadingAttributes > & {
	align?: string;
	textAlign?: string;
	textColor?: string;
	customTextColor?: string;
	className?: string;
};

export interface HeadingEditProps extends BlockEditProps< HeadingAttributes > {
	style?: React.CSSProperties;
}

export interface HeadingTransformAttributes {
	content?: string;
	anchor?: string;
	style?: {
		typography?: {
			textAlign?: string;
		};
	};
	[ key: string ]: unknown;
}
