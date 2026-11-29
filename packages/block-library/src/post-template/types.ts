export interface PostTemplateAttributes {
	layout?: {
		type?: string;
		columnCount?: number;
		minimumColumnWidth?: number;
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface PostTemplateQuery {
	perPage?: number;
	offset?: number;
	postType?: string;
	order?: string;
	orderBy?: string;
	author?: number;
	search?: string;
	exclude?: number[];
	sticky?: string;
	inherit?: boolean;
	taxQuery?: {
		include?: Record< string, number[] >;
		exclude?: Record< string, number[] >;
	};
	parents?: number[];
	pages?: number;
	format?: string[];
	excludeCurrent?: boolean;
	[ key: string ]: unknown;
}

export interface PostTemplateBlockContext {
	query?: PostTemplateQuery;
	templateSlug?: string;
	previewPostType?: string;
	postId?: number;
}
