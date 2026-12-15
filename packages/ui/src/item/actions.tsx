import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef } from '@wordpress/element';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ActionsProps } from './types';

/**
 * The controls of the row. They sit beside the link or button of the row,
 * not inside it. Give each one an accessible name that includes its row,
 * such as "Reset background color".
 */
export const Actions = forwardRef< HTMLDivElement, ActionsProps >(
	function ItemActions( { render, ...props }, ref ) {
		// Only checks that the actions are inside a row.
		useRowContext( 'Actions' );

		return useRender( {
			// A `div`, so that it can hold block content, such as a field.
			defaultTagName: 'div',
			render,
			ref,
			props: mergeProps< 'div' >( { className: styles.actions }, props ),
		} );
	}
);

Actions.displayName = 'Item.Actions';
