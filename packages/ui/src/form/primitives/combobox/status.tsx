import { Combobox as _Combobox } from '@base-ui/react/combobox';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import type { ComboboxStatusProps } from './types';
import itemPopupStyles from '../../../utils/css/item-popup.module.scss';

/**
 * Announces a status message politely to screen readers. Use it for the
 * status of an asynchronously loaded list, and for the number of results in
 * any grouped list, including when the items are filtered synchronously. See
 * the [Usage Guidelines](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-primitives-combobox--usage-guidelines)
 * for how to announce the number of results.
 *
 * Keep this element mounted. Do not hide it with `display: none`, `hidden`,
 * `aria-hidden`, or by omitting the component. Change or omit the children
 * instead.
 */
export const Status = forwardRef< HTMLDivElement, ComboboxStatusProps >(
	function UnforwardedStatus( { className, ...restProps }, ref ) {
		return (
			<_Combobox.Status
				className={ clsx( itemPopupStyles.status, className ) }
				ref={ ref }
				{ ...restProps }
			/>
		);
	}
);
