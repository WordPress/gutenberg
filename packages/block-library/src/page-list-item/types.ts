import type { BlockEditProps } from '@wordpress/blocks';
import type { NavigationColorContext } from '../navigation/types';

export interface PageListItemAttributes extends Record< string, unknown > {
	id?: number;
	label?: string;
	title?: string;
	link?: string;
	hasChildren?: boolean;
}

export interface PageListItemContext extends NavigationColorContext {
	showSubmenuIcon?: boolean;
	openSubmenusOnClick?: boolean;
	submenuVisibility?: string;
	submenuDisplay?: string;
	layout?: { orientation?: string };
}

export type PageListItemEditProps = BlockEditProps< PageListItemAttributes > & {
	context: PageListItemContext;
};
