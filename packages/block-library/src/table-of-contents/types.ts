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
