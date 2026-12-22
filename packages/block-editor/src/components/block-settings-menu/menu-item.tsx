import { Icon as WCIcon } from '@wordpress/components';
import { cloneElement, forwardRef, isValidElement } from '@wordpress/element';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type {
	ComponentProps,
	ForwardedRef,
	HTMLAttributes,
	MouseEvent,
	ReactNode,
} from 'react';

export const MENU_ITEM_ATTRIBUTE = 'data-block-settings-menu-item';

type MenuShortcut = NonNullable<
	ComponentProps< typeof Menu.Item >[ 'shortcut' ]
>;

/**
 * Shortcut in any of the shapes the legacy `MenuItem` took.
 */
type LegacyShortcut =
	string | null | MenuShortcut | { display: string; ariaLabel?: string };

/**
 * Props of the legacy `MenuItem` and its `Button` that the menu has no use
 * for. They are left out of the item's markup.
 */
type IgnoredLegacyProps = {
	accessibleWhenDisabled?: unknown;
	iconPosition?: unknown;
	isDestructive?: unknown;
	showTooltip?: unknown;
	size?: unknown;
	tooltipPosition?: unknown;
	variant?: unknown;
	__next40pxDefaultSize?: unknown;
};

export type BlockSettingsMenuItemProps = Omit<
	HTMLAttributes< HTMLElement >,
	'children' | 'onClick' | 'role'
> &
	IgnoredLegacyProps & {
		/**
		 * Label of the item.
		 */
		children?: ReactNode;

		/**
		 * Whether the item closes the menu when it's clicked. The item leaves it
		 * open by default, as the legacy menu did, so it can call `onClose` itself.
		 */
		closeOnClick?: boolean;

		/**
		 * Whether the item is disabled.
		 */
		disabled?: boolean;

		/**
		 * Address the item navigates to, which turns it into a link.
		 */
		href?: string;

		/**
		 * Icon rendered before the label, as an element or a Dashicon slug.
		 */
		icon?: ComponentProps< typeof WCIcon >[ 'icon' ];

		/**
		 * Description rendered below the label.
		 */
		info?: ReactNode;

		/**
		 * Whether a checkable item is checked.
		 */
		isSelected?: boolean;

		/**
		 * Accessible name of the item.
		 */
		label?: string;

		/**
		 * Callback invoked when the item is selected.
		 */
		onClick?: ( event?: MouseEvent< HTMLElement > ) => void;

		/**
		 * Role of the item. Plugins pass `null` for the default one.
		 */
		role?: string | null;

		/**
		 * Keyboard shortcut of the item.
		 */
		shortcut?: LegacyShortcut;

		/**
		 * Content rendered after the label.
		 */
		suffix?: ReactNode;

		/**
		 * Target of a link item.
		 */
		target?: string;
	};

/**
 * Converts the shortcut shapes the legacy `MenuItem` took, a string or an
 * object of `display` and `ariaLabel`, to the one the menu takes.
 *
 * @param shortcut Shortcut in any accepted shape.
 *
 * @return Shortcut of a menu item.
 */
function adaptShortcut( shortcut?: LegacyShortcut ) {
	if ( ! shortcut ) {
		return undefined;
	}

	if ( typeof shortcut === 'string' ) {
		return { displayShortcut: shortcut, label: shortcut } as MenuShortcut;
	}

	if ( 'displayShortcut' in shortcut ) {
		return shortcut;
	}

	return {
		displayShortcut: shortcut.display,
		label: shortcut.ariaLabel ?? shortcut.display,
	} as MenuShortcut;
}

/**
 * Renders the icon of an item as its prefix. SVG icons often leave out their
 * fill, which then defaults to the text color.
 *
 * @param icon Icon of the item.
 *
 * @return The prefix of the item.
 */
function getPrefix( icon: BlockSettingsMenuItemProps[ 'icon' ] ) {
	// Plugins pass `'none'` to hide the icon.
	if ( ! icon || ( icon as unknown ) === 'none' ) {
		return undefined;
	}

	if (
		isValidElement< ComponentProps< 'svg' > >( icon ) &&
		icon.props.viewBox !== undefined
	) {
		return (
			<Menu.PrefixIcon
				icon={
					icon.props.fill === undefined
						? cloneElement( icon, { fill: 'currentColor' } )
						: icon
				}
			/>
		);
	}

	return <WCIcon icon={ icon } size={ 16 } />;
}

function UnforwardedBlockSettingsMenuItem(
	{
		'aria-checked': ariaChecked,
		'aria-label': ariaLabel,
		children,
		closeOnClick = false,
		disabled,
		href,
		icon,
		info,
		isSelected,
		label,
		onClick,
		role,
		shortcut,
		suffix,
		target,
		accessibleWhenDisabled,
		iconPosition,
		isDestructive,
		showTooltip,
		size,
		tooltipPosition,
		variant,
		__next40pxDefaultSize,
		...props
	}: BlockSettingsMenuItemProps,
	ref: ForwardedRef< HTMLDivElement >
) {
	// `label` named the legacy item, and was its only text when the item had
	// just an icon. The menu has no such items, so the label is shown instead.
	// The menu's own `label` is typeahead text.
	const hasChildren = !! children || children === 0;
	const itemLabel = (
		<Menu.ItemLabel>{ hasChildren ? children : label }</Menu.ItemLabel>
	);
	const itemAriaLabel = ariaLabel ?? ( hasChildren ? label : undefined );
	const description = info ? (
		<Menu.ItemDescription>{ info }</Menu.ItemDescription>
	) : null;
	const prefix = getPrefix( icon );
	const sharedProps = {
		ref,
		'aria-label': itemAriaLabel,
		closeOnClick,
		onClick,
		prefix,
		shortcut: adaptShortcut( shortcut ),
		suffix,
		...props,
		// Tells the item apart from the legacy ones when a component renders it.
		[ MENU_ITEM_ATTRIBUTE ]: prefix ? 'with-icon' : '',
	};
	const checked =
		isSelected ?? ( ariaChecked === true || ariaChecked === 'true' );
	const isMixed = isSelected === undefined && ariaChecked === 'mixed';

	if ( role === 'menuitemcheckbox' && ! isMixed ) {
		return (
			<Menu.CheckboxItem
				{ ...sharedProps }
				checked={ checked }
				disabled={ disabled }
			>
				{ itemLabel }
				{ description }
			</Menu.CheckboxItem>
		);
	}

	// A link item has no disabled state: it would still render an active
	// anchor. A disabled one falls through to an inert `Menu.Item`.
	if ( href !== undefined && ! disabled ) {
		return (
			<Menu.LinkItem { ...sharedProps } href={ href } target={ target }>
				{ itemLabel }
				{ description }
			</Menu.LinkItem>
		);
	}

	// `Menu.RadioItem` only works inside a `Menu.RadioGroup`, which a fill
	// cannot join, and `Menu.CheckboxItem` has no mixed state. Both fall back
	// to a plain item carrying the role and the state itself.
	const checkableProps =
		role === 'menuitemradio' || role === 'menuitemcheckbox'
			? { role, 'aria-checked': isMixed ? ( 'mixed' as const ) : checked }
			: {};

	return (
		<Menu.Item
			{ ...sharedProps }
			{ ...checkableProps }
			disabled={ disabled }
		>
			{ itemLabel }
			{ description }
		</Menu.Item>
	);
}

/**
 * Renders an item of the block options menu from the props of the legacy
 * `MenuItem`. Other packages use it instead of the menu parts, which only
 * share their context within the package they are bundled into.
 */
export const BlockSettingsMenuItem = forwardRef(
	UnforwardedBlockSettingsMenuItem
);
