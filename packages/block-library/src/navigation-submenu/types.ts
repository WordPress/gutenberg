import type { BlockEditProps } from '@wordpress/blocks';
import type { NavigationColorContext } from '../navigation/types';
import type { NavigationLinkAttributes } from '../navigation-link/types';

export interface NavigationSubmenuAttributes extends NavigationLinkAttributes {
	isTopLevelItem?: boolean;
	isParentSubmenu?: boolean;
}

export interface NavigationSubmenuContext extends NavigationColorContext {
	showSubmenuIcon?: boolean;
	maxNestingLevel: number;
	openSubmenusOnClick?: boolean;
	submenuVisibility?: string;
	submenuDisplay?: string;
	layout?: { orientation?: string };
}

export type NavigationSubmenuEditProps =
	BlockEditProps< NavigationSubmenuAttributes > & {
		context: NavigationSubmenuContext;
	};

export interface NavigationSubmenuIconContext {
	context?: string;
}
