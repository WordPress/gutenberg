import type { StyledBlockAttributes } from '../utils/types';

export interface PostExcerptAttributes extends StyledBlockAttributes {
	moreText?: string;
	showMoreOnNewLine?: boolean;
	excerptLength?: number;
	className?: string;
}

export interface PostExcerptContext {
	postId?: number;
	postType?: string;
	queryId?: number;
}
