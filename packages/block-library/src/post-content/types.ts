export interface PostContentAttributes {
	tagName: string;
	dropCap?: boolean;
	style?: {
		typography?: {
			textAlign?: string;
		};
	};
	[ key: string ]: unknown;
}

export interface PostContentBlockContext {
	postId?: number;
	postType?: string;
	queryId?: number;
}
