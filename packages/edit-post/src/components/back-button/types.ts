import type { ComponentProps } from 'react';
import type { Button as WCButton } from '@wordpress/components';

export interface InitialPost {
	type: string;
	id: number;
}

export interface FullscreenModeCloseProps {
	showTooltip?: boolean;
	icon?: ComponentProps< typeof WCButton >[ 'icon' ];
	href?: string;
	initialPost?: InitialPost;
}

export interface BackButtonProps {
	initialPost?: InitialPost;
}

export interface BackButtonFillProps {
	length: number;
}
