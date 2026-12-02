import type { StyledBlockAttributes } from '../utils/types';

export interface PostTitleAttributes extends StyledBlockAttributes {
	level: number;
	levelOptions?: number[];
	isLink: boolean;
	rel: string;
	linkTarget: string;
	placeholder?: string;
	fitText?: boolean;
}

export interface PostTitleBlockContext {
	postId?: number;
	postType?: string;
	queryId?: number;
	/** Whether the post is shown read-only, e.g. in a template for it. */
	postIsReadOnly?: boolean;
}
