import { forwardRef } from '@wordpress/element';
import { useMergeRefs, useResizeObserver } from '@wordpress/compose';
import { mergeProps, useRender } from '@base-ui/react';
import type { ComboboxListFooterProps } from './types';
import itemPopupStyles from '../../../utils/css/item-popup.module.scss';

/**
 * A layout container for the footer row in the `List`,
 * for holding a single `Item` that triggers the creation of a new item.
 * It stays at the bottom of the list while the other items scroll.
 */
export const ListFooter = forwardRef< HTMLDivElement, ComboboxListFooterProps >(
	function UnforwardedListFooter( { render, ...props }, ref ) {
		const resizeObserverRef = useResizeObserver< HTMLDivElement >(
			( [ { target, borderBoxSize } ] ) => {
				const list = target.parentElement;
				// The list reserves this height as scroll padding, so that
				// highlighted items don't scroll under the footer.
				list?.style.setProperty(
					'--_wp-ui-list-footer-block-size',
					`${ borderBoxSize[ 0 ].blockSize }px`
				);
				// The list may have scrolled before this height was known.
				list?.querySelector( '[data-highlighted]' )?.scrollIntoView( {
					block: 'nearest',
				} );
			},
			{ box: 'border-box' }
		);
		const element = useRender( {
			defaultTagName: 'div',
			render,
			ref: useMergeRefs( [ ref, resizeObserverRef ] ),
			props: mergeProps< 'div' >(
				{
					className: itemPopupStyles[ 'list-footer' ],
					// Keep the sticky wrapper out of Chromium's accessibility
					// tree, so the item is a direct child of the listbox.
					role: 'presentation',
				},
				props
			),
		} );

		return element;
	}
);
