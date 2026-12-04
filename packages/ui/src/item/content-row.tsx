import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef } from '@wordpress/element';
import { useRow } from './use-row';
import type { ContentRowProps } from './types';

/**
 * A row of static content. The row is not a target: only the controls in
 * its `Item.Actions` are interactive.
 *
 * ```jsx
 * <Item.ContentRow>
 * 	<Item.Label>Soft shadow</Item.Label>
 * 	<Item.Actions>
 * 		<Button variant="outline">Edit</Button>
 * 	</Item.Actions>
 * </Item.ContentRow>
 * ```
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
