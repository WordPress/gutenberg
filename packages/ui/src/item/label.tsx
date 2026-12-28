import clsx from 'clsx';
import { forwardRef, useEffect } from '@wordpress/element';
import { Text } from '../text';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { LabelProps } from './types';
import { withId } from './with-id';

/**
 * The name of the row. In a link or button row it names the control,
 * unless the row has its own `aria-label` or `aria-labelledby`, which
 * should then include the label text. Match the heading of the screen the
 * row opens, or name the command it runs.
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
				// The control of a link or button row takes its name from
				// here. Without `aria-hidden`, screen readers would read
				// the label twice.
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
