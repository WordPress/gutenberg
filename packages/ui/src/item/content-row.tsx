import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef } from '@wordpress/element';
import { useRow } from './use-row';
import type { ContentRowProps } from './types';

/**
 * A row that is not a target. Only the controls in its `Item.Actions`, and
 * its `Item.ReorderHandle` in a sortable group, are interactive.
 */
export const ContentRow = forwardRef< HTMLDivElement, ContentRowProps >(
	function ItemContentRow( { density, render, ...props }, ref ) {
		const row = useRow( { isActivatable: false, density } );

		const element = useRender( {
			defaultTagName: 'div',
			render,
			ref,
			props: mergeProps< 'div' >( { className: row.className }, props ),
		} );

		return row.wrap( element );
	}
);

ContentRow.displayName = 'Item.ContentRow';
