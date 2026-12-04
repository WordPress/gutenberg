import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { Text } from '../text';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { LabelProps } from './types';
import { withId } from './with-id';

/**
 * The name of the row. In `Item.LinkRow` and `Item.ButtonRow` it is the
 * accessible name of the link or button, and is required unless the row
 * has an `aria-label` or `aria-labelledby` of its own. That name replaces
 * the label, so it should include the visible label text. It should match
 * the heading of the screen the row opens, or name the command it runs.
 */
export const Label = forwardRef< HTMLSpanElement, LabelProps >(
	function ItemLabel( { className, render, ...props }, ref ) {
		const context = useRowContext( 'Label' );
		const register = context?.register;
		const id = context?.isActivatable ? context.labelId : props.id;

		useEffect( () => register?.( 'label' ), [ register ] );

		return (
			<Text
				ref={ ref }
				variant="body-md"
				{ ...props }
				render={ withId( render, id ) }
				id={ id }
				// The control of an activatable row takes its name from
				// this element. Without `aria-hidden`, a screen reader
				// would read the same text a second time after the control.
				aria-hidden={
					context?.isActivatable ? true : props[ 'aria-hidden' ]
				}
				className={ clsx(
					defenseStyles.span,
					styles.label,
					className
				) }
			/>
		);
	}
);

Label.displayName = 'Item.Label';
