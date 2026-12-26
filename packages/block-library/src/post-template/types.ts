export interface PostTemplateAttributes {
	layout?: {
		type?: string;
		columnCount?: number;
		minimumColumnWidth?: string;
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface PostTemplateQuery {
	perPage?: number | null;
	offset?: number;
	postType?: string;
	order?: string;
	orderBy?: string;
	author?: number | string;
	search?: string;
	exclude?: number[];
	sticky?: string;
	inherit?: boolean;
	taxQuery?: {
		include?: Record< string, number[] >;
		exclude?: Record< string, number[] >;
	} | null;
	parents?: number[];
	pages?: number;
	format?: string[];
	excludeCurrent?: boolean | null;
	matchCurrentPostType?: boolean;
	[ key: string ]: unknown;
}

export interface PostTemplateBlockContext {
	query?: PostTemplateQuery;
	templateSlug?: string;
	previewPostType?: string;
	postType?: string;
	postId?: number;
}
