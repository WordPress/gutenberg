import type { ReactNode } from 'react';
import { isRTL } from '@wordpress/i18n';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	ButtonLink,
	Tooltip,
} from '@wordpress/ui';
import styles from './style.module.scss';

/**
 * Where a rail item's tooltip goes: beside the rail, over the canvas.
 */
export const tooltipPositioner = (
	<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
);

/**
 * A section of the rail. Each one holds items of one kind, so that what
 * leaves the editor and what stays in it are told apart.
 *
 * @param props          Component props.
 * @param props.label    The section's name, for assistive technology.
 * @param props.children The section's items.
 */
export function RailGroup( {
	label,
	children,
}: {
	label: string;
	children: ReactNode;
} ) {
	return (
		<div role="group" aria-label={ label } className={ styles.group }>
			{ children }
		</div>
	);
}

/**
 * A rail item that goes to another screen. It looks like the rail's buttons,
 * with its name in a tooltip, but is a link.
 *
 * @param props          Component props.
 * @param props.href     Where the link goes.
 * @param props.label    The link's name, shown in its tooltip and announced.
 * @param props.children The link's icon.
 */
export function RailLink( {
	href,
	label,
	children,
}: {
	href: string;
	label: string;
	children: ReactNode;
} ) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<ButtonLink
						className={ styles.link }
						href={ href }
						size="compact"
						variant="minimal"
						tone="neutral"
						aria-label={ label }
					/>
				}
			>
				{ children }
			</Tooltip.Trigger>
			<Tooltip.Popup positioner={ tooltipPositioner }>
				{ label }
			</Tooltip.Popup>
		</Tooltip.Root>
	);
}
