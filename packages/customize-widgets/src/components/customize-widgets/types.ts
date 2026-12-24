import type {
	CustomizeAPI,
	CustomizeWidgetsSettings,
	SidebarControl,
} from '../../types';

export interface CustomizeWidgetsProps {
	api: CustomizeAPI;
	sidebarControls: SidebarControl[];
	blockEditorSettings: CustomizeWidgetsSettings;
}
