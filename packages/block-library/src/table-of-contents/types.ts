import type { NestedHeadingData } from './utils';

export type TableOfContentsAttributes = {
	onlyIncludeCurrentPage: boolean;
	maxLevel?: number;
	ordered: boolean;
};

export type DeprecatedTableOfContentsAttributes = TableOfContentsAttributes & {
	headings?: Array< {
		content: string;
		level: number;
		link: string | null;
	} >;
};

export interface TableOfContentsToolbarProps {
	canDetach: boolean;
	clientId: string;
	headingTree: NestedHeadingData[];
	ordered: boolean;
	setAttributes: ( attrs: Partial< TableOfContentsAttributes > ) => void;
}

export interface UseHeadingsOptions {
	clientId: string;
	postId?: number;
	postType?: string;
	onlyIncludeCurrentPage?: boolean;
	maxLevel?: number;
}

export interface DeprecatedHeading {
	content: string;
	level: number;
	link: string | null;
}

export interface DeprecatedNestedHeading {
	heading: DeprecatedHeading;
	children: DeprecatedNestedHeading[] | null;
}

export interface DeprecatedTableOfContentsListProps {
	nestedHeadingList: DeprecatedNestedHeading[];
	ordered?: boolean;
}
