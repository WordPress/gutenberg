import type { ReactNode } from 'react';
import type { SidebarControl } from '../../types';

export interface SidebarControlsContextValue {
	/**
	 * The controls of every sidebar.
	 */
	sidebarControls: SidebarControl[];
	/**
	 * The control of the sidebar that is being edited.
	 */
	activeSidebarControl: SidebarControl | null;
}

export interface SidebarControlsProps extends SidebarControlsContextValue {
	children: ReactNode;
}
