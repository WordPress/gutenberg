import { mergeProps, useRender } from '@base-ui/react';
import { forwardRef, useEffect } from '@wordpress/element';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ActionsProps } from './types';

/**
 * The controls of the row, each with its own activation target. They sit
 * above the link or button of an `Item.LinkRow` or `Item.ButtonRow`; they
 * are not inside it.
 *
 * The row does not add its label to the names of these controls. Give each
 * control a name that includes the row it acts on, such as "Reset
 * background color".
 */
export const Actions = forwardRef< HTMLDivElement, ActionsProps >(
	function ItemActions( { render, ...props }, ref ) {
		const context = useRowContext( 'Actions' );
		const register = context?.register;

		useEffect( () => register?.( 'actions' ), [ register ] );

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
