import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { Text } from '../text';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { DescriptionProps } from './types';
import { withId } from './with-id';

/**
 * Supporting text. In `Item.LinkRow` and `Item.ButtonRow` it is also the
 * accessible description of the link or button. Keep it to one or two short
 * sentences, at most about 150 characters.
 */
export const Description = forwardRef< HTMLSpanElement, DescriptionProps >(
	function ItemDescription( { className, render, ...props }, ref ) {
		const context = useRowContext( 'Description' );
		const register = context?.register;
		const id = context?.isActivatable ? context.descriptionId : props.id;

		useEffect( () => register?.( 'description' ), [ register ] );

		return (
			<Text
				ref={ ref }
				variant="body-sm"
				{ ...props }
				render={ withId( render, id ) }
				id={ id }
				className={ clsx( styles.description, className ) }
			/>
		);
	}
);

Description.displayName = 'Item.Description';
