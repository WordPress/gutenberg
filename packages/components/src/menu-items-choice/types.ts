import type { ShortcutProps } from '../shortcut/types';
import type { ButtonAsButtonProps } from '../button/types';
import type { WidenOptionValue } from '../utils/types';

export type MenuItemsChoiceProps< T extends string | number = string > = {
	/**
	 * Array of choices.
	 *
	 * @default []
	 */
	choices: readonly MenuItemChoice< T >[];
	/**
	 * Value of currently selected choice (should match a `value` property
	 * from a choice in `choices`).
	 */
	value: NoInfer< WidenOptionValue< T > >;
	/**
	 * Callback function to be called with the selected choice when user
	 * selects a new choice.
	 */
	onSelect: ( value: NoInfer< WidenOptionValue< T > > ) => void;

	/**
	 * Callback function to be called with a choice when user
	 * hovers over a new choice (will be empty on mouse leave).
	 *
	 * @default noop
	 */
	onHover?: ( value: NoInfer< WidenOptionValue< T > > | null ) => void;
};

export type MenuItemChoice< T extends string | number = string > = {
	/**
	 * Human-readable label for choice.
	 */
	label: string;
	/**
	 * Unique value for choice.
	 */
	value: T;
	/**
	 * Whether the menu item is disabled.
	 */
	disabled?: ButtonAsButtonProps[ 'disabled' ];
	/**
	 * Additional information which will be rendered below the given label.
	 */
	info?: string;
	/**
	 * Optional keyboard sequence to trigger choice with keyboard shortcut
	 * (e.g. `ctrl+s`).
	 */
	shortcut?: ShortcutProps[ 'shortcut' ];
	/**
	 * Aria compliant label.
	 */
	[ 'aria-label' ]?: string;
};
