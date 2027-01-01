import type { Block, BlockEditProps } from '@wordpress/blocks';
import type { store as coreStore } from '@wordpress/core-data';
import type { ComponentType, ReactNode, RefObject } from 'react';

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
	slug?: string;
	theme?: string;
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
	slug?: string;
	status?: string;
	title?: {
		raw?: string;
		rendered?: string;
	};
	[ key: string ]: unknown;
}

export interface CreateNavigationMenuOptions {
	/**
	 * The slug the created Navigation Menu should adopt, so that a block
	 * referencing its menu by slug resolves to it.
	 */
	slug?: string;
	/**
	 * Whether to give the created Navigation Menu a slug no other menu holds,
	 * so that a block can reference it by slug before it is published. Ignored
	 * when `slug` is set.
	 */
	assignUniqueSlug?: boolean;
}

export type CreateNavigationMenuFn = (
	title?: string | null,
	blocks?: Block[],
	postStatus?: string,
	options?: CreateNavigationMenuOptions
) => Promise< NavigationMenuRecord >;

export interface AccessibleDescriptionProps {
	id?: string;
	children?: ReactNode;
}

export interface AccessibleMenuDescriptionProps {
	id?: string;
	menuTitle?: string;
}

export interface DeletedNavigationWarningProps {
	onCreateNew: () => void;
	canCreate?: boolean;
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
	getEntityRecord: (
		kind: string,
		name: string,
		key: number,
		query?: Record< string, unknown >
	) => unknown;
	getEditedEntityRecord: (
		kind: string,
		name: string,
		key: number
	) => unknown;
	hasFinishedResolution: (
		selectorName: 'getEditedEntityRecord' | 'getEntityRecord',
		args?: unknown[]
	) => boolean;
};

/**
 * The Navigation Menu selected by a Navigation block, as returned by
 * `useNavigationMenu`. `title` is a plain string: the raw title of a menu the
 * user can edit, or the decoded rendered title of a read-only menu.
 */
export interface SelectedNavigationMenu {
	id?: number;
	status?: string;
	title?: string;
	[ key: string ]: unknown;
}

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

export interface ClassicMenuRecord {
	id: number;
	name: string;
	[ key: string ]: unknown;
}

export interface NavigationMenuBlockAttributes {
	[ key: string ]: unknown;
	ref?: number;
	slug?: string;
	textColor?: string;
	customTextColor?: string;
	rgbTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
	rgbBackgroundColor?: string;
	showSubmenuIcon?: boolean;
	submenuVisibility?: string;
	overlayMenu?: string;
	overlay?: string;
	icon?: string;
	hasIcon?: boolean;
	__unstableLocation?: string;
	overlayBackgroundColor?: string;
	customOverlayBackgroundColor?: string;
	overlayTextColor?: string;
	customOverlayTextColor?: string;
	maxNestingLevel?: number;
	templateLock?: string | false;
	layout?: NavigationLayoutConfig & Record< string, unknown >;
	style?: {
		color?: {
			text?: string;
			background?: string;
		};
		typography?: {
			fontFamily?: string;
			textDecoration?: string;
			[ key: string ]: unknown;
		};
	} & Record< string, unknown >;
}

export type NavigationSetAttributes =
	BlockEditProps< NavigationMenuBlockAttributes >[ 'setAttributes' ];

export type NavigateToEntityRecordOptions = {
	postId: string;
	postType: string;
	viewport?: string;
};

export interface WithColorsProp {
	color?: string;
	class?: string;
	slug?: string;
	name?: string;
}

export interface OverlayMenuIconProps {
	icon?: string | null;
}

export interface OverlayVisibilityControlProps {
	overlayMenu?: string;
	setAttributes: NavigationSetAttributes;
}

export interface OverlayMenuPreviewControlsProps {
	hasIcon?: boolean;
	icon?: string;
	setAttributes: NavigationSetAttributes;
}

export interface OverlayMenuPreviewProps {
	setAttributes: NavigationSetAttributes;
	hasIcon?: boolean;
	icon?: string;
}

export interface OverlayMenuPreviewButtonProps {
	isResponsive?: boolean;
	overlayMenuPreview: boolean;
	setOverlayMenuPreview: ( isOpen: boolean ) => void;
	hasIcon?: boolean;
	icon?: string;
	setAttributes: NavigationSetAttributes;
	overlayMenuPreviewClasses?: string;
	overlayMenuPreviewId?: string;
	containerStyle?: Record< string, string | number | undefined >;
}

export interface OverlayPanelProps {
	overlayMenu?: string;
	overlay?: string;
	setAttributes: NavigationSetAttributes;
	onNavigateToEntityRecord?: (
		options: NavigateToEntityRecordOptions
	) => void;
	overlayMenuPreview: boolean;
	setOverlayMenuPreview: ( isOpen: boolean ) => void;
	hasIcon?: boolean;
	icon?: string;
	overlayMenuPreviewClasses?: string;
	overlayMenuPreviewId?: string;
	isResponsive?: boolean;
	currentTheme?: string;
	hasOverlays?: boolean;
}

export interface OverlayPreviewProps {
	overlay?: string;
	currentTheme?: string;
}

export interface OverlayTemplatePartSelectorProps {
	overlay?: string;
	overlayMenu?: string;
	setAttributes: NavigationSetAttributes;
	onNavigateToEntityRecord?: (
		options: NavigateToEntityRecordOptions
	) => void;
	isCreatingOverlay?: boolean;
	setIsCreatingOverlay?: ( isCreating: boolean ) => void;
}

export interface PlaceholderPreviewProps {
	isVisible?: boolean;
}

export interface ResponsiveWrapperProps {
	children: ReactNode;
	id: string;
	isOpen: boolean;
	isResponsive?: boolean;
	onToggle: ( isOpen: boolean ) => void;
	isHiddenByDefault?: boolean;
	overlayBackgroundColor: WithColorsProp;
	overlayTextColor: WithColorsProp;
	hasIcon?: boolean;
	icon?: string | null;
	overlay?: string;
	onNavigateToEntityRecord?: (
		options: NavigateToEntityRecordOptions
	) => void;
}

export interface NavigationMenuSelectorProps {
	currentMenuId?: number | null;
	clientId?: string;
	onSelectNavigationMenu?: ( menuId: number ) => void;
	onSelectClassicMenu?: (
		menu: ClassicMenuRecord
	) => Promise< unknown > | void;
	onCreateNew?: () => Promise< unknown > | void;
	actionLabel?: string;
	isManageMenusButtonDisabled?: boolean;
}

export interface NavigationListViewHeaderProps {
	clientId: string;
	blockEditingMode?: string | null;
	currentMenuId?: number | null;
	onSelectClassicMenu: (
		menu: ClassicMenuRecord
	) => Promise< unknown > | void;
	onSelectNavigationMenu: ( menuId: number ) => void;
	onCreateNew: () => Promise< unknown > | void;
	isManageMenusButtonDisabled?: boolean;
}

export interface MenuInspectorControlsProps {
	clientId: string;
	createNavigationMenuIsSuccess?: boolean;
	createNavigationMenuIsError?: boolean;
	currentMenuId?: number | null;
	isLoading?: boolean;
	isNavigationMenuMissing?: boolean;
	isManageMenusButtonDisabled?: boolean;
	onCreateNew: () => Promise< unknown > | void;
	onSelectClassicMenu: (
		menu: ClassicMenuRecord
	) => Promise< unknown > | void;
	onSelectNavigationMenu: ( menuId: number ) => void;
	blockEditingMode?: string | null;
}

export interface NavigationInnerBlocksProps {
	clientId: string;
	hasCustomPlaceholder?: boolean;
	orientation?: 'horizontal' | 'vertical';
	templateLock?: string | false;
}

export interface UnsavedInnerBlocksProps {
	blocks: Block[];
	createNavigationMenu: (
		menuTitle?: string | null,
		blocks?: Block[],
		status?: string
	) => Promise< unknown >;
	hasSelection?: boolean;
}

export interface NavigationPlaceholderProps {
	isSelected?: boolean;
	currentMenuId?: number | null;
	clientId: string;
	canUserCreateNavigationMenus?: boolean;
	isResolvingCanUserCreateNavigationMenus?: boolean;
	onSelectNavigationMenu: ( menuId: number ) => void;
	onSelectClassicMenu: (
		menu: ClassicMenuRecord
	) => Promise< unknown > | void;
	onCreateEmpty: () => Promise< unknown > | void;
}

export interface NavigationEditProps extends BlockEditProps< NavigationMenuBlockAttributes > {
	setTextColor: ( value?: string ) => void;
	setBackgroundColor: ( value?: string ) => void;
	setOverlayTextColor: ( value?: string ) => void;
	setOverlayBackgroundColor: ( value?: string ) => void;
	textColor: WithColorsProp;
	backgroundColor: WithColorsProp;
	overlayTextColor: WithColorsProp;
	overlayBackgroundColor: WithColorsProp;
	isImmediateChildOfNavigation?: boolean;
	hasSubmenuIndicatorSetting?: boolean;
	hasColorSettings?: boolean;
	hasResponsiveMenu?: boolean;
	navRef?: RefObject< HTMLElement | null >;
	customPlaceholder?: ComponentType< NavigationPlaceholderProps > | null;
	__unstableLayoutClassNames?: string;
}

export interface EditedNavigationMenuRecord {
	title?: string;
}

export interface NavigationBlockContextValue {
	isSelectionWithinCurrentSection?: boolean;
}

export interface UnsavedInnerBlocksSelectResult {
	isSaving?: boolean;
	hasResolvedAllNavigationMenus?: boolean;
}

export interface DeprecatedNavigationAttributes {
	navigationMenuId?: number;
	layout?: Record< string, unknown >;
	itemsJustification?: string;
	orientation?: string;
	openSubmenusOnClick?: boolean | null;
	submenuVisibility?: string;
	rgbTextColor?: string;
	rgbBackgroundColor?: string;
	textColor?: string;
	backgroundColor?: string;
	style?: {
		typography?: Record< string, string >;
		[ key: string ]: unknown;
	};
	isResponsive?: boolean;
	[ key: string ]: unknown;
}

export interface NavigationAddPageButtonProps {
	clientId: string;
}

export interface ColorToolsProps {
	textColor: WithColorsProp;
	setTextColor: ( value?: string ) => void;
	backgroundColor: WithColorsProp;
	setBackgroundColor: ( value?: string ) => void;
	overlayTextColor: WithColorsProp;
	setOverlayTextColor: ( value?: string ) => void;
	overlayBackgroundColor: WithColorsProp;
	setOverlayBackgroundColor: ( value?: string ) => void;
	clientId: string;
	navRef: RefObject< HTMLElement | null >;
	hasCustomOverlay: boolean;
}

export interface NavigationColorSetting {
	colorValue: string | undefined;
	label: string;
	onColorChange: ( value?: string ) => void;
	resetAllFilter: () => void;
	clearable: boolean;
	enableAlpha: boolean;
}

export interface NavigationLayoutSupportConfig {
	default?: Record< string, unknown >;
}

export interface MainContentProps {
	clientId: string;
	currentMenuId?: number | null;
	isLoading?: boolean;
	isNavigationMenuMissing?: boolean;
	onCreateNew: () => Promise< unknown > | void;
	expandRevision: () => void;
}

export type GetEditedTemplatePartRecord = (
	kind: string,
	name: string,
	recordId: string,
	query?: Record< string, unknown >
) => { content?: string; blocks?: Block[] } | undefined;
