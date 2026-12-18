import type { ReactNode } from 'react';
import type { CustomizeAPI, SidebarControl } from '../../types';

export interface FocusControlProps {
	api: CustomizeAPI;
	sidebarControls: SidebarControl[];
	children: ReactNode;
}

/**
 * A "ref-like" object with the ID of the widget to focus.
 */
export interface FocusedWidgetIdRef {
	current: string | null;
}

export type FocusControlContextValue = [
	FocusedWidgetIdRef,
	( widgetId: string ) => void,
];
