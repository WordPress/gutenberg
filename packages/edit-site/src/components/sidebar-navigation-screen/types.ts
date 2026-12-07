import type { ReactNode } from 'react';

export interface SidebarNavigationScreenProps {
	isRoot?: boolean;
	title: ReactNode;
	actions?: ReactNode;
	content?: ReactNode;
	footer?: ReactNode;
	description?: ReactNode;
	backPath?: string;
}
