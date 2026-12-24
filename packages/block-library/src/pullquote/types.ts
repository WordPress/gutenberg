import type { RichTextData } from '@wordpress/rich-text';

export type PullQuoteAttributes = {
	value?: string | RichTextData;
	citation?: string | RichTextData;
	anchor?: string;
	textAlign?: string;
	style?: {
		typography?: {
			textAlign?: string;
		};
		[ key: string ]: unknown;
	};
};

export type PullQuoteTransformBlockAttributes = {
	content?: string;
	anchor?: string;
};

export type DeprecatedPullQuoteAttributes = Omit<
	PullQuoteAttributes,
	'value' | 'citation'
> & {
	value?: string;
	citation?: string;
	textAlign?: string;
	className?: string;
	mainColor?: string;
	customMainColor?: string;
	textColor?: string;
	customTextColor?: string;
	figureStyle?: string;
	align?: string;
};

export type PullQuoteDeprecatedStyle = {
	border?: {
		color?: string;
	};
	color?: {
		background?: string;
		text?: string;
	};
};
