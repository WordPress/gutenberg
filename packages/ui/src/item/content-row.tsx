import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef } from '@wordpress/element';
import { useRow } from './use-row';
import type { ContentRowProps } from './types';

/**
 * A row that is not a target. Only the controls in its `Item.Actions` are
 * interactive.
 */
export const ContentRow = forwardRef< HTMLDivElement, ContentRowProps >(
	function ItemContentRow( { children, density, render, ...props }, ref ) {
		const row = useRow( { isActivatable: false, density } );

		const element = useRender( {
			defaultTagName: 'div',
			render,
			ref,
			props: mergeProps< 'div' >( { className: row.className }, props, {
				children: row.layout( children ),
			} ),
		} );

		return row.wrap( element );
	}
);

ContentRow.displayName = 'Item.ContentRow';
