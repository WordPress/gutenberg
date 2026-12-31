import clsx from 'clsx';
import styles from './inline-icon.module.scss';
import type { InlineIconProps } from './types';

export const InlineIcon = ( {
	icon,
	className,
	...props
}: InlineIconProps ) => {
	const IconComponent = icon;
	return (
		<IconComponent
			aria-hidden
			className={ clsx( styles.icon, className ) }
			{ ...props }
		/>
	);
};
