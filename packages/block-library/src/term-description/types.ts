import type { StyledBlockAttributes } from '../utils/types';

export interface TermDescriptionDeprecatedV1Attributes extends StyledBlockAttributes {
	className?: string;
}

export interface TermDescriptionBlockContext {
	termId?: string | number;
	taxonomy?: string;
}
