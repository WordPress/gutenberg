import { Autocomplete as _Autocomplete } from '@base-ui/react/autocomplete';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import type { AutocompleteListProps } from './types';
import itemPopupStyles from '../../../utils/css/item-popup.module.scss';

/**
 * The list of items, which scrolls when its items don't fit. In an inline
 * list, give it a `max-height` so that the list scrolls on its own and group
 * labels stay pinned while their items scroll. It is out of the Tab order,
 * since the arrow keys move through the items from the input.
 *
 * When an inline list scrolls, its items reach the scrollbar. To keep them
 * clear of it, give the list an inline-end padding. To keep the items' width
 * when the scrollbar appears or disappears, set `scrollbar-gutter: stable`.
 *
 * Inside a padded container such as a `Popover`, you can move the scrollbar to
 * the container's edge instead. Set the list's inline-end padding to the
 * container's padding, and its inline-end margin to the negative of that value.
 */
export const List = forwardRef< HTMLDivElement, AutocompleteListProps >(
	function UnforwardedList( { className, ...restProps }, ref ) {
		return (
			<_Autocomplete.List
				className={ clsx( itemPopupStyles.list, className ) }
				ref={ ref }
				{ ...restProps }
			/>
		);
	}
);
