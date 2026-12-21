import { Menu as _Menu } from '@base-ui/react/menu';
import type { ForwardedRef, JSX, RefAttributes } from 'react';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { MenuGroupContext, useMenuGroupContext } from './context';
import styles from './style.module.scss';
import type { RadioGroupProps } from './types';

/**
 * Groups related radio menu items.
 *
 * Put `Menu.GroupLabel` inside this component to label the radio group.
 * Do not wrap it in `Menu.Group` or put `Menu.Group` inside it.
 */
const RadioGroup = forwardRef( function MenuRadioGroup< Value >(
	{ className, value, ...props }: RadioGroupProps< Value >,
	ref: ForwardedRef< HTMLDivElement >
) {
	const parentGroup = useMenuGroupContext();
	if ( process.env.NODE_ENV !== 'production' && parentGroup === 'group' ) {
		throw new Error(
			'Menu.RadioGroup: Cannot be nested inside Menu.Group. Move Menu.RadioGroup outside Menu.Group and put its Menu.GroupLabel inside Menu.RadioGroup.'
		);
	}

	return (
		<MenuGroupContext.Provider value="radio-group">
			<_Menu.RadioGroup< Value >
				ref={ ref }
				className={ clsx( styles[ 'radio-group' ], className ) }
				// Base UI treats `null` as a controlled value that selects no
				// item, but its types only allow `undefined`.
				value={ value as Value | undefined }
				{ ...props }
			/>
		</MenuGroupContext.Provider>
	);
} ) as < Value = unknown >(
	props: RadioGroupProps< Value > & RefAttributes< HTMLDivElement >
) => JSX.Element;

export { RadioGroup };
