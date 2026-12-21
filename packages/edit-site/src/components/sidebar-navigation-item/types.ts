import type { ComponentProps, ReactNode } from 'react';
import type { __experimentalItem as WCItem } from '@wordpress/components';
import type { Icon } from '@wordpress/icons';

export type SidebarNavigationItemProps = ComponentProps< typeof WCItem > & {
	icon?: ComponentProps< typeof Icon >[ 'icon' ];
	href?: string;
	withChevron?: boolean;
	suffix?: ReactNode;
	uid?: string;
	to?: string;
	activeOnRouteName?: string;
	isHidden?: boolean;
};
