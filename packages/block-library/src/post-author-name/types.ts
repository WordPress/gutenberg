import type { StyledBlockAttributes } from '../utils/types';

export interface PostAuthorNameAttributes extends StyledBlockAttributes {
	isLink: boolean;
	linkTarget: string;
}

export interface PostAuthorNameBlockContext {
	postType?: string;
	postId?: number;
}
