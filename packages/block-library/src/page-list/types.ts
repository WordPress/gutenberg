import type { Block, BlockEditProps } from '@wordpress/blocks';
import type { HTMLAttributes } from 'react';
import type { NavigationColorContext } from '../navigation/types';

export interface PageListAttributes extends Record< string, unknown > {
	parentPageID: number;
}

export interface PageListContext extends NavigationColorContext {
	showSubmenuIcon?: boolean;
	openSubmenusOnClick?: boolean;
	submenuVisibility?: string;
	submenuDisplay?: string;
	layout?: { orientation?: string };
	'core/isInsideSubmenu'?: boolean;
}

export type PageListEditProps = BlockEditProps< PageListAttributes > & {
	context: PageListContext;
};

export interface PageListRecord {
	id: number;
	link: string;
	menu_order?: number;
	parent: number;
	title: {
		raw?: string;
		rendered: string;
	};
	type: string;
}

export interface PageTreeOption {
	value: number;
	label: string;
	rawName: string;
}

export interface DetachPageListDialogProps {
	isBusy: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

export interface BlockContentProps {
	blockProps: HTMLAttributes< HTMLElement >;
	innerBlocksProps: HTMLAttributes< HTMLUListElement >;
	hasResolvedPages: boolean;
	blockList: Block[];
	pages: PageListRecord[] | null;
	parentPageID: number;
}

export interface UseConvertToNavigationLinksOptions {
	clientId: string;
	pages: PageListRecord[] | null;
	parentClientId?: string;
	parentPageID: number;
}
