import type { Block } from '@wordpress/blocks';
import type { WidgetAreaAttributes } from '../../blocks/widget-area/types';

export interface SidebarHeaderProps {
	selectedWidgetAreaBlock: Block< WidgetAreaAttributes > | null | undefined;
}

export interface SidebarContentProps extends SidebarHeaderProps {
	hasSelectedNonAreaBlock: boolean;
	currentArea: string;
	isGeneralSidebarOpen: boolean;
}

export interface WidgetAreasProps {
	selectedWidgetAreaId: WidgetAreaAttributes[ 'id' ];
}
