import type { StyledBlockAttributes } from '../utils/types';

export interface TermNameAttributes extends Record< string, unknown > {
	level?: number;
	isLink?: boolean;
	levelOptions?: number[];
}

export interface TermNameDeprecatedV1Attributes extends StyledBlockAttributes {
	level?: number;
	isLink?: boolean;
	levelOptions?: number[];
}

export interface TermNameBlockContext {
	termId?: string | number;
	taxonomy?: string;
}
