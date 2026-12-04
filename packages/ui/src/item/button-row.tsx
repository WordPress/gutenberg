import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { Button } from '../button';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import styles from './style.module.css';
import { useRow } from './use-row';
import type { ButtonRowProps } from './types';

/**
 * A row that runs a command, or that opens a popup. The whole row is the
 * button.
 *
 * The button is an empty element that covers the row; it does not wrap the
 * row. Controls in `Item.Actions` sit above it, so nothing interactive is
 * nested and each control keeps its own target.
 *
 * `className` and `style` apply to the row. The `ref`, the `render` prop
 * and all other props apply to the button.
 *
 * ```jsx
 * <Item.ButtonRow onClick={ openColorPicker }>
 * 	<Item.Label>Background</Item.Label>
 * 	<Item.Actions>
 * 		<IconButton icon={ reset } label="Reset background color" />
 * 	</Item.Actions>
 * </Item.ButtonRow>
 * ```
 */
export const ButtonRow = forwardRef< HTMLButtonElement, ButtonRowProps >(
	function ItemButtonRow(
		{
			children,
			className,
			density,
			style,
			// Not passed on, for JavaScript callers: the row has no pressed style.
			'aria-pressed': ariaPressed,
			...props
		},
		ref
	) {
		const row = useRow( {
			isActivatable: true,
			density,
			// The row reads the naming props, and its labelling is applied
			// after the consumer props, so they need no separate handling.
			aria: props,
		} );

		return row.wrap(
			<div className={ clsx( row.className, className ) } style={ style }>
				<Button
					ref={ ref }
					variant="unstyled"
					{ ...props }
					{ ...row.labelling }
					className={ clsx(
						// The button can render as another element, such as
						// a `div`, which the admin styles strip of its outline.
						defenseStyles.div,
						styles.surface,
						styles[ 'is-button' ]
					) }
				/>
				{ children }
			</div>
		);
	}
);

ButtonRow.displayName = 'Item.ButtonRow';
