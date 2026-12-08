import type { ReactNode } from 'react';

export type NavigationDirection = 'back' | 'forward' | null;

export interface NavigationState {
	direction: NavigationDirection;
	focusSelector: string | null;
}

export interface SidebarNavigation {
	get: () => NavigationState;
	navigate: (
		direction: NavigationDirection,
		focusSelector?: string | null
	) => void;
}

export interface SidebarContentWrapperProps {
	children: ReactNode;
	shouldAnimate?: boolean;
}

export interface SidebarNavigationProviderProps {
	children: ReactNode;
}

export interface SidebarContentProps extends SidebarContentWrapperProps {
	routeKey: string;
}
