import type { __experimentalUseBorderProps as useBorderProps } from '@wordpress/block-editor';

export type SearchTagName = '' | 'search' | 'form';

export type SearchAttributes = {
	label?: string;
	showLabel: boolean;
	placeholder: string;
	width?: number;
	widthUnit?: string;
	buttonText?: string;
	buttonPosition: string;
	buttonUseIcon: boolean;
	query: Record< string, unknown >;
	tagName: SearchTagName;
	align?: string;
	style?: Parameters< typeof useBorderProps >[ 0 ][ 'style' ] & {
		layout?: { selfStretch?: string };
	};
};

export interface SearchContext {
	isSearchInputVisible: boolean;
	ariaLabelCollapsed: string;
	ariaLabelExpanded: string;
	inputId: string;
}
