import type { SidebarNavigationItemProps } from '../sidebar-navigation-item/types';

export interface ViewListItem {
	slug: string;
	title: string;
	count?: number | null;
}

export interface DataViewsSidebarContentProps {
	postType: string;
	resolveIcon?: (
		view: ViewListItem
	) => SidebarNavigationItemProps[ 'icon' ];
}
