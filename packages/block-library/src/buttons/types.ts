import type { StyledBlockAttributes } from '../utils/types';

export interface ButtonsAttributes extends StyledBlockAttributes {
	fontSize?: string;
	layout?: {
		type?: string;
		orientation?: 'horizontal' | 'vertical';
		justifyContent?: string;
		[ key: string ]: unknown;
	};
}

export interface ButtonsDeprecatedAttributes extends ButtonsAttributes {
	contentJustification?: string;
	orientation?: string;
	align?: string;
}

export interface ButtonTransformAttributes {
	className?: string;
	[ key: string ]: unknown;
}

export interface ParagraphTransformAttributes {
	content?: string;
	[ key: string ]: unknown;
}
