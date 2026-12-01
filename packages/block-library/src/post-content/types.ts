export interface PostContentAttributes {
	tagName: string;
	[ key: string ]: unknown;
}

export interface PostContentBlockContext {
	postId?: number;
	postType?: string;
	queryId?: number;
	templateSlug?: string;
}
