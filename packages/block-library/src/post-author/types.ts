import type { StyledBlockAttributes } from '../utils/types';

export interface PostAuthorAttributes extends StyledBlockAttributes {
	avatarSize: number;
	showAvatar: boolean;
	showBio?: boolean;
	byline?: string;
	isLink: boolean;
	linkTarget: string;
	style?: {
		spacing?: Record< string, unknown >;
		color?: {
			duotone?: unknown;
			[ key: string ]: unknown;
		};
		[ key: string ]: unknown;
	};
}

export interface PostAuthorBlockContext {
	postType?: string;
	postId?: number;
	queryId?: number;
	/** Whether the post is shown read-only, e.g. in a template for it. */
	postIsReadOnly?: boolean;
}
