import type { StyledBlockAttributes } from '../utils/types';

export interface PostAuthorBiographyBlockContext {
	postType?: string;
	postId?: number;
}

export interface PostAuthorBiographyDeprecatedV1Attributes extends StyledBlockAttributes {
	className?: string;
}
