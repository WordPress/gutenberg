export interface AvatarAttributes {
	// Resetting the user control stores `null`.
	userId?: number | null;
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
	minSize: number;
	maxSize: number;
	alt: string;
}
