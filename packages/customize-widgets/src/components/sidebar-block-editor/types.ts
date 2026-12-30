import type { ReactNode } from 'react';
import type { uploadMedia } from '@wordpress/media-utils';
import type {
	CustomizeWidgetsSettings,
	InserterOuterSection,
	InspectorSection,
	SidebarWidget,
} from '../../types';
import type SidebarAdapter from './sidebar-adapter';

/**
 * Called when the widgets of a sidebar change, with the widgets before and
 * after the change.
 */
export type WidgetsSubscriber = (
	prevWidgets: SidebarWidget[],
	nextWidgets: SidebarWidget[]
) => void;

/**
 * The arguments that the block editor calls `mediaUpload` with.
 */
export interface MediaUploadArgs extends Omit<
	Parameters< typeof uploadMedia >[ 0 ],
	'onError'
> {
	onError?: ( message: string ) => void;
}

export interface SidebarBlockEditorProps {
	blockEditorSettings: CustomizeWidgetsSettings;
	sidebar: SidebarAdapter;
	inserter: InserterOuterSection;
	inspector: InspectorSection;
}

export interface SidebarEditorProviderProps {
	sidebar: SidebarAdapter;
	settings: CustomizeWidgetsSettings;
	children: ReactNode;
}
