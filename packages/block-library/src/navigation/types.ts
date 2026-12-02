import type { Block } from '@wordpress/blocks';
import type { store as coreStore } from '@wordpress/core-data';
import type { ReactNode } from 'react';

export interface NavigationColorContext {
	textColor?: string;
	customTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
	overlayTextColor?: string;
	customOverlayTextColor?: string;
	overlayBackgroundColor?: string;
	customOverlayBackgroundColor?: string;
	style?: {
		color?: {
			text?: string;
			background?: string;
		};
	};
}

export interface NavigationColors {
	textColor?: string;
	customTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
}

export interface TemplatePartRecord {
	title: {
		rendered: string;
	};
	area?: string;
}

export interface NavigationLayoutConfig {
	justifyContent?: string | null;
	orientation?: string | null;
	flexWrap?: string | null;
}

export interface UseLayoutCustomPropertiesOptions {
	clientId: string;
	layout?: NavigationLayoutConfig;
	style?: Record<
		string,
		{ layout?: NavigationLayoutConfig; [ key: string ]: unknown }
	>;
}

export interface UseNavigationNoticeOptions {
	name?: string;
	message?: string;
}

export interface NavigationMenuRecord {
	id: number;
	status?: string;
	title?: {
		raw?: string;
		rendered?: string;
	};
	[ key: string ]: unknown;
}

export type CreateNavigationMenuFn = (
	title?: string | null,
	blocks?: Block[],
	postStatus?: string
) => Promise< NavigationMenuRecord >;

export interface AccessibleDescriptionProps {
	id?: string;
	children?: ReactNode;
}

export interface AccessibleMenuDescriptionProps {
	id?: string;
}

export interface DeletedNavigationWarningProps {
	onCreateNew: () => void;
	isNotice?: boolean;
}

export interface DeletedOverlayWarningProps {
	onClear: () => void;
	onCreate: () => void;
	isCreating?: boolean;
}

export interface ManageMenusButtonProps {
	className?: string;
	disabled?: boolean;
	isMenuItem?: boolean;
}

export interface AddSubmenuItemProps {
	clientId: string;
	onClose: () => void;
	updateExpansion: ( action: { type: string; clientIds: string[] } ) => void;
	setInsertedBlockClientId: ( clientId: string | null ) => void;
}

export interface LeafMoreMenuProps {
	clientId: string;
	updateExpansion: ( action: { type: string; clientIds: string[] } ) => void;
	setInsertedBlockClientId: ( clientId: string | null ) => void;
	[ key: string ]: unknown;
}

export interface NavigationLinkUIProps {
	insertedBlockClientId: string;
	setInsertedBlockClientId: ( clientId: string | null ) => void;
	allowedBlockNames?: string[];
}

export interface NavigationMenuDeleteControlProps {
	onDelete: () => void;
}

export interface WPNavMenuItem {
	id: number;
	parent?: number;
	menu_order: number;
	type: string;
	type_label?: string;
	object?: string;
	object_id?: number;
	title?: {
		raw?: string;
		rendered?: string;
	};
	content?: {
		raw?: string;
	};
	xfn?: string[];
	classes?: string[];
	attr_title?: string;
	description?: string;
	url?: string;
	target?: string;
	children?: WPNavMenuItem[];
}

export interface MenuItemsToBlocksResult {
	innerBlocks: Block[];
	mapping: Record< number, string >;
}

export type NavigationViewTrigger = 'click' | 'hover' | 'focus';

export interface NavigationViewContext {
	type: 'overlay' | 'submenu';
	ariaLabel?: string | null;
	hasCustomOverlay?: boolean;
	isClosing?: boolean;
	closingTimeout?: ReturnType< typeof setTimeout > | null;
	modal?: HTMLElement | null;
	previousFocus?: HTMLElement | null;
	firstFocusableElement?: HTMLElement | null;
	lastFocusableElement?: HTMLElement | null;
	overlayOpenedBy: Record< string, boolean >;
	submenuOpenedBy: Record< string, boolean >;
}

export interface NavigationViewStore {
	state: {
		roleAttribute: 'dialog' | null;
		ariaModal: 'true' | null;
		ariaLabel: string | null | undefined;
		isMenuOpen: boolean;
		isMenuClosing: boolean;
		isMenuVisible: boolean;
		menuOpenedBy: Record< string, boolean >;
		isSubmenuOpen: boolean;
	};
	actions: {
		openMenuOnHover: ( event?: PointerEvent ) => void;
		closeMenuOnHover: ( event?: PointerEvent ) => void;
		openMenuOnClick: () => void;
		closeMenuOnClick: () => void;
		openMenuOnFocus: () => void;
		toggleMenuOnClick: () => void;
		handleMenuKeydown: ( event: KeyboardEvent ) => void;
		handleMenuFocusout: ( event: FocusEvent ) => void;
		openMenu: ( menuOpenedOn?: NavigationViewTrigger ) => void;
		closeMenu: ( menuClosedOn?: NavigationViewTrigger ) => void;
		handleOverlayAnimationEnd: ( event: AnimationEvent ) => void;
	};
	callbacks: {
		initMenu: () => void;
		focusFirstElement: () => void;
	};
}

export type NavigationCoreSelect = ( store: typeof coreStore ) => {
	getEntityRecord: ( kind: string, name: string, key: number ) => unknown;
	getEditedEntityRecord: (
		kind: string,
		name: string,
		key: number
	) => unknown;
	hasFinishedResolution: (
		selectorName: 'getEditedEntityRecord',
		args?: unknown[]
	) => boolean;
};

export interface CurrentThemeTemplatePartAreas {
	stylesheet?: string;
	default_template_part_areas?: Array< {
		area: string;
		icon: string;
		label: string;
	} >;
}

export interface TemplatePartBlockAttributes {
	theme?: string;
	slug?: string;
}

export interface TemplatePartAreaEntity {
	area?: string;
}

export interface NavigationOverlayPattern {
	content?: string;
}
