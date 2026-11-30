import type { StyledBlockAttributes } from '../utils/types';

export interface SiteTaglineAttributes extends StyledBlockAttributes {
	level?: number;
	levelOptions?: number[];
	className?: string;
}
