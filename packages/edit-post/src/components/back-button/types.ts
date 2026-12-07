import type { ComponentProps } from 'react';
import type { Button } from '@wordpress/components';

export interface InitialPost {
	type: string;
	id: number;
}

export interface FullscreenModeCloseProps {
	showTooltip?: boolean;
	icon?: ComponentProps< typeof Button >[ 'icon' ];
	href?: string;
	initialPost?: InitialPost;
}

export interface BackButtonProps {
	initialPost?: InitialPost;
}

export interface BackButtonFillProps {
	length: number;
}
