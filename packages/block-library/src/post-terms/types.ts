import type { StyledBlockAttributes } from '../utils/types';

export interface PostTermsAttributes extends StyledBlockAttributes {
	term?: string;
	separator?: string;
	prefix?: string;
	suffix?: string;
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
	rest_base?: string;
	visibility?: {
		publicly_queryable?: boolean;
	};
	labels?: {
		no_terms?: string;
	};
}
