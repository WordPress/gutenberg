import type { StyledBlockAttributes } from '../utils/types';

export interface PostTermsAttributes extends StyledBlockAttributes {
	term?: string;
	separator?: string;
	prefix?: string;
	suffix?: string;
	isLink?: boolean;
	className?: string;
}

export interface PostTermsContext {
	postId?: number;
	postType?: string;
}

export interface PostTerm {
	id: number;
	link: string;
	name: string;
}

export interface TaxonomySummary {
	slug?: string;
	visibility?: {
		public?: boolean;
		publicly_queryable?: boolean;
	};
	labels?: {
		no_terms?: string;
	};
}
