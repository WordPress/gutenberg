import type { StyledBlockAttributes } from '../utils/types';

export interface TermNameAttributes extends Record< string, unknown > {
	level?: number;
	isLink?: boolean;
	levelOptions?: number[];
}

export type TermNameDeprecatedV1Attributes = TermNameAttributes &
	StyledBlockAttributes;

export interface TermNameBlockContext {
	termId?: string | number;
	taxonomy?: string;
}
