export interface PostContentAttributes {
	tagName: string;
	[ key: string ]: unknown;
}

export interface PostContentBlockContext {
	postId?: number;
	postType?: string;
	queryId?: number;
	/** Whether the post is shown read-only, e.g. in a template for it. */
	postIsReadOnly?: boolean;
}
