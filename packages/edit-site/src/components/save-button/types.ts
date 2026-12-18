import type { ComponentProps } from 'react';
import type { Button as WCButton } from '@wordpress/components';

type ButtonProps = ComponentProps< typeof WCButton >;

export interface SaveButtonProps {
	className?: string;
	variant?: ButtonProps[ 'variant' ] | null;
	showTooltip?: boolean;
	showReviewMessage?: boolean;
	icon?: ButtonProps[ 'icon' ];
	size?: ButtonProps[ 'size' ];
	__next40pxDefaultSize?: boolean;
}

/**
 * The fields of a dirty entity record that the save button reads.
 */
export interface DirtyEntityRecord {
	kind: string;
	name: string;
	key: string | number;
}
