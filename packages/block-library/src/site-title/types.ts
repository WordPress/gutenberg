import type { StyledBlockAttributes } from '../utils/types';

export interface SiteTitleAttributes extends StyledBlockAttributes {
	level?: number;
	levelOptions?: number[];
	isLink?: boolean;
	linkTarget?: string;
	fitText?: boolean;
	className?: string;
}
