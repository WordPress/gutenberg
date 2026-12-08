import type { BaseControlProps } from '../base-control/types';
import type { WidenOptionValue } from '../utils/types';

export type ComboboxControlOption< T extends string | number = string > = {
	label: string;
	value: T;
	disabled?: boolean;
	[ key: string ]: any;
};

export type ComboboxControlProps< T extends string | number = string > = Pick<
	BaseControlProps,
	| '__nextHasNoMarginBottom'
	| 'className'
	| 'label'
	| 'hideLabelFromVision'
	| 'help'
> & {
	/**
	 * Custom renderer invoked for each option in the suggestion list.
	 * The render prop receives as its argument an object containing, under the `item` key,
	 * the single option's data (directly from the array of data passed to the `options` prop).
	 */
	__experimentalRenderItem?: ( args: {
		item: ComboboxControlOption< T >;
	} ) => React.ReactNode;
	/**
	 * Deprecated. Use `__next40pxDefaultSize` instead.
	 *
	 * @default false
	 * @deprecated
	 * @ignore
	 */
	__next36pxDefaultSize?: boolean;
	/**
	 * Start opting into the larger default height that will become the default size in a future version.
	 *
	 * @deprecated Default behavior since WordPress 7.1. Prop can be safely removed.
	 * @ignore
	 */
	__next40pxDefaultSize?: boolean;
	/**
	 * Show a reset button to clear the input.
	 *
	 * @default true
	 */
	allowReset?: boolean;
	/**
	 * Automatically expand the dropdown when the control is focused.
	 * If the control is clicked, the dropdown will expand regardless of this prop.
	 *
	 * @default true
	 */
	expandOnFocus?: boolean;
	/**
	 * Customizable UI messages.
	 */
	messages?: {
		/**
		 * The message to announce to screen readers when a suggestion is selected.
		 *
		 * @default `__( 'Item selected.' )`
		 */
		selected: string;
	};
	/**
	 * Function called with the selected value changes.
	 */
	onChange?: ( value: NoInfer< WidenOptionValue< T > > | null ) => void;
	/**
	 * Function called when the control's search input value changes. The argument contains the next input value.
	 *
	 * @default noop
	 */
	onFilterValueChange?: ( value: string ) => void;
	/**
	 * The options that can be chosen from.
	 */
	options: ComboboxControlOption< T >[];
	/**
	 * The current value of the control.
	 */
	value?: NoInfer< WidenOptionValue< T > > | null;
	/**
	 * If passed, the combobox input will show a placeholder string if no values are present.
	 */
	placeholder?: string;
	/**
	 * Show a spinner (and hide the suggestions dropdown) while data
	 * about the matching suggestions (ie the `options` prop) is loading
	 *
	 * @default false
	 */
	isLoading?: boolean;
};
