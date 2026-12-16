import type { ReactNode } from 'react';
import clsx from 'clsx';
import { isRTL } from '@wordpress/i18n';
import { Tooltip } from '@wordpress/ui';
import styles from './style.module.scss';

/**
 * Where a rail item's tooltip goes: beside the rail, over what is next to it.
 */
export const tooltipPositioner = (
	<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
);

/**
 * A section of the rail. Each one holds items of one kind.
 *
 * @param props           Component props.
 * @param props.label     The section's name, for assistive technology.
 * @param props.className A class for the section.
 * @param props.children  The section's items.
 */
export function RailGroup( {
	label,
	className,
	children,
}: {
	label: string;
	className?: string;
	children: ReactNode;
} ) {
	return (
		<div
			role="group"
			aria-label={ label }
			className={ clsx( styles.group, className ) }
		>
			{ children }
		</div>
	);
}
