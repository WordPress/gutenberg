import type { StyledBlockAttributes } from '../utils/types';

export interface PostTimeToReadAttributes extends StyledBlockAttributes {
	displayAsRange?: boolean;
	displayMode?: 'time' | 'words' | string;
	averageReadingSpeed?: number;
	className?: string;
}

export interface PostTimeToReadContext {
	postId?: number;
	postType?: string;
}
