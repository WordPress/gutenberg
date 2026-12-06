import type { SidebarNavigationItemProps } from '../sidebar-navigation-item/types';

export interface RecordWithRevisionLinks {
	_links?: {
		'predecessor-version'?: { id: number }[];
		'version-history'?: { count: number }[];
	};
}

export type SidebarNavigationScreenDetailsFooterProps = Omit<
	SidebarNavigationItemProps,
	'children'
> & {
	record?: RecordWithRevisionLinks;
	revisionsCount?: number;
};
