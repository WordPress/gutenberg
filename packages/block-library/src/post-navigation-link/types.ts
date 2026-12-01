import type { StyledBlockAttributes } from '../utils/types';

export interface PostNavigationLinkAttributes extends StyledBlockAttributes {
	type?: 'next' | 'previous' | string;
	label?: string;
	showTitle?: boolean;
	linkLabel?: boolean;
	arrow?: 'none' | 'arrow' | 'chevron';
	taxonomy?: string;
	className?: string;
}

export interface PostNavigationLinkContext {
	postType?: string;
}
