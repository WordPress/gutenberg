import type { StyledBlockAttributes } from '../utils/types';

export interface BacklinksAttributes extends StyledBlockAttributes {
	heading?: string;
	level: number;
	showContext: boolean;
	postsToShow: number;
}
