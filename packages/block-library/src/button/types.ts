import type { RichTextData } from '@wordpress/rich-text';

export interface ButtonStyle {
	border?: {
		radius?: number | string;
		[ key: string ]: string | number | undefined;
	};
	dimensions?: {
		width?: string;
		[ key: string ]: string | undefined;
	};
	typography?: {
		fontSize?: string;
		textAlign?: string;
		[ key: string ]: string | undefined;
	};
	color?: {
		text?: string;
		background?: string;
		gradient?: string;
		[ key: string ]: string | undefined;
	};
	[ state: `:${ string }` ]: ButtonStyle | undefined;
	[ key: string ]: unknown;
}

export interface ButtonAttributes {
	ariaLabel?: string;
	tagName?: 'a' | 'button';
	type?: string;
	url?: string;
	title?: string;
	text?: string | RichTextData;
	linkTarget?: string;
	rel?: string;
	placeholder?: string;
	backgroundColor?: string;
	textColor?: string;
	gradient?: string;
	textAlign?: string;
	className?: string;
	style?: ButtonStyle;
	metadata?: {
		name?: string;
		bindings?: Record<
			string,
			{
				source: string;
				args?: Record< string, unknown >;
			}
		>;
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface ButtonDeprecatedAttributes extends ButtonAttributes {
	width?: number;
	borderRadius?: number;
	align?: string;
	customTextColor?: string;
	customBackgroundColor?: string;
	customGradient?: string;
	color?: string;
	fontSize?: string;
}

export interface UpdatedLinkAttributesOptions {
	rel?: string;
	url?: string | null;
	opensInNewTab?: boolean;
	nofollow?: boolean;
}

export interface ContentControlsProps {
	text?: string | RichTextData;
	url?: string;
	opensInNewTab: boolean;
	isTextEditable: boolean;
	isLinkEditable: boolean;
	setText: ( value: string ) => void;
	setLink: ( changes: Partial< UpdatedLinkAttributesOptions > ) => void;
	unlink: () => void;
}

export interface ButtonEditorSettings {
	__experimentalCreatePageEntity?: ( args: {
		title: string;
		status: string;
	} ) => Promise< {
		id: number;
		type: string;
		title: { rendered: string };
		link: string;
	} >;
	__experimentalUserCanCreatePages?: boolean;
}

export interface ButtonBinding {
	source: string;
	args?: Record< string, unknown >;
}

export interface ButtonDimensionSizes {
	custom?: { slug: string; size: string }[];
	theme?: { slug: string; size: string }[];
	default?: { slug: string; size: string }[];
}

export type ButtonSettingsTuple = [
	boolean | Record< string, unknown > | undefined,
	{ wideSize?: string } | undefined,
	ButtonDimensionSizes | undefined,
];
