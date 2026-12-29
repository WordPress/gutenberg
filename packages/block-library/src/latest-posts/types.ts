export interface LatestPostsCategory {
	id: number;
	name?: string;
}

export interface LatestPostsLayout {
	type?: 'default' | 'grid' | 'constrained' | string;
	columnCount?: number;
	minimumColumnWidth?: string;
	[ key: string ]: unknown;
}

export interface LatestPostsAttributes {
	categories?: LatestPostsCategory[];
	selectedAuthor?: number;
	postsToShow?: number;
	displayPostContent?: boolean;
	displayPostContentRadio?: 'excerpt' | 'full_post' | string;
	excerptLength?: number;
	displayAuthor?: boolean;
	displayPostDate?: boolean;
	order?: 'asc' | 'desc' | string;
	orderBy?: string;
	displayFeaturedImage?: boolean;
	featuredImageAlign?: 'left' | 'center' | 'right' | string;
	featuredImageSizeSlug?: string;
	featuredImageSizeWidth?: number | null;
	featuredImageSizeHeight?: number | null;
	addLinkToFeaturedImage?: boolean;
	layout?: LatestPostsLayout;
	postLayout?: string;
	columns?: number;
	style?: {
		typography?: {
			textDecoration?: string;
			[ key: string ]: unknown;
		};
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface LatestPostAuthor {
	id?: number;
	name: string;
}

export interface LatestPostFeaturedMedia {
	source_url?: string;
	alt_text?: string;
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
}

export interface LatestPostRecord {
	id: number;
	link: string;
	date_gmt?: string;
	title: {
		rendered: string;
	};
	excerpt: {
		rendered: string;
		raw?: string;
	};
	content: {
		rendered: string;
	};
	_embedded?: {
		'wp:featuredmedia'?: LatestPostFeaturedMedia[];
		author?: LatestPostAuthor[];
	};
}
