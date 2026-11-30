export interface AvatarAttributes {
	userId?: number;
	size: number;
	isLink: boolean;
	linkTarget: string;
	[ key: string ]: unknown;
}

export interface AvatarBlockContext {
	postType?: string;
	postId?: number;
	commentId?: number | null;
}

export interface AvatarData {
	src: string;
	minSize: number | string;
	maxSize: number;
	alt: string;
}
