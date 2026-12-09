export interface PostReference {
	postId: number | string;
	postType: string;
	revisionId?: number;
}

export interface PostHistoryItem {
	post: PostReference;
	previousRenderingMode?: string;
	selectedBlockClientId?: string | null;
}

export type PostHistoryAction =
	| {
			type: 'push';
			post: PostReference;
			previousRenderingMode: string;
			selectedBlockClientId: string | null;
	  }
	| {
			type: 'pop';
			post?: undefined;
			previousRenderingMode?: undefined;
			selectedBlockClientId?: undefined;
	  };
