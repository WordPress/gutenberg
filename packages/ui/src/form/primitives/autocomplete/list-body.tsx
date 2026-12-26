import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef } from '@wordpress/element';
import type { AutocompleteListBodyProps } from './types';
import itemPopupStyles from '../../../utils/css/item-popup.module.scss';

/**
 * A layout container in the `List` for holding `Item`s. The `List` itself
 * scrolls, so give the `List`, not the list body, a `max-height` in an
 * inline list.
 */
export const ListBody = forwardRef< HTMLDivElement, AutocompleteListBodyProps >(
	function UnforwardedListBody( { render, ...props }, ref ) {
		const element = useRender( {
			defaultTagName: 'div',
			render,
			ref,
			props: mergeProps< 'div' >(
				{ className: itemPopupStyles[ 'list-body' ] },
				props
			),
		} );

		return element;
	}
);
