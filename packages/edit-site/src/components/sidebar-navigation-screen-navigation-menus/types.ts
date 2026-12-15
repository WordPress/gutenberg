import type { ReactNode } from 'react';
import type { SidebarNavigationItemProps } from '../sidebar-navigation-item/types';
import type { SidebarNavigationScreenProps } from '../sidebar-navigation-screen/types';

export interface LeafMoreMenuProps {
	clientId: string;
	updateExpansion: ( action: { type: string; clientIds: string[] } ) => void;
	setInsertedBlockClientId: ( clientId: string | null ) => void;
	[ key: string ]: unknown;
}

/**
 * The attributes of a navigation item that the menu reads.
 */
export interface NavigationItemAttributes {
	kind?: string;
	id?: number;
	type?: string;
}

export interface NavigationMenuContentProps {
	rootClientId: string;
}

export interface SidebarNavigationScreenNavigationMenusProps {
	backPath?: SidebarNavigationScreenProps[ 'backPath' ];
}

export interface SidebarNavigationScreenWrapperProps extends Pick<
	SidebarNavigationScreenProps,
	'actions' | 'description' | 'backPath'
> {
	children?: SidebarNavigationScreenProps[ 'content' ];
	title?: SidebarNavigationScreenProps[ 'title' ];
	/** Shown after the screen's content. */
	footer?: ReactNode;
}

export type NavMenuItemProps = SidebarNavigationItemProps & {
	postId: number;
};
