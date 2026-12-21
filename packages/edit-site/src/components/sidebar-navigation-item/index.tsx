import clsx from 'clsx';
import { __experimentalItem as WCItem, FlexBlock } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { isRTL } from '@wordpress/i18n';
import { chevronRightSmall, chevronLeftSmall, Icon } from '@wordpress/icons';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { useContext } from '@wordpress/element';
import type { MouseEvent } from 'react';
import { unlock } from '../../lock-unlock';
import { SidebarNavigationContext } from '../sidebar';
import type { SidebarNavigationItemProps } from './types';

const { useHistory, useLink, useLocation } = unlock( routerPrivateApis );

export default function SidebarNavigationItem( {
	isHidden = false,
	...props
}: SidebarNavigationItemProps ) {
	if ( isHidden ) {
		return null;
	}

	return <SidebarNavigationItemContent { ...props } />;
}

function SidebarNavigationItemContent( {
	className,
	icon,
	withChevron = false,
	suffix,
	uid,
	to,
	onClick,
	activeOnRouteName,
	children,
	...props
}: Omit< SidebarNavigationItemProps, 'isHidden' > ) {
	const history = useHistory();
	const linkProps = useLink( to );
	const { name } = useLocation();
	const { navigate } = useContext( SidebarNavigationContext );

	const isActive = activeOnRouteName && name === activeOnRouteName;
	// If there is no custom click handler, create one that navigates to `params`.
	function handleClick( e: MouseEvent< HTMLDivElement > ) {
		if ( onClick ) {
			onClick( e );
			navigate( 'forward' );
		} else if ( to ) {
			e.preventDefault();
			history.navigate( to );
			// Items without a `uid`, such as the views of a screen, keep the
			// selector that brings focus back to the item that opened it.
			navigate( 'forward', uid ? `[id="${ uid }"]` : null );
		}
	}

	return (
		<WCItem
			className={ clsx(
				'edit-site-sidebar-navigation-item',
				{ 'with-suffix': ! withChevron && suffix },
				className
			) }
			id={ uid }
			onClick={ handleClick }
			href={ to ? linkProps.href : undefined }
			aria-current={ isActive ? true : undefined }
			{ ...props }
		>
			<Stack direction="row" align="center" justify="start" gap="sm">
				{ icon && <Icon icon={ icon } size={ 24 } /> }
				<FlexBlock>{ children }</FlexBlock>
				{ withChevron && (
					<Icon
						icon={ isRTL() ? chevronLeftSmall : chevronRightSmall }
						className="edit-site-sidebar-navigation-item__drilldown-indicator"
						size={ 24 }
					/>
				) }
				{ ! withChevron && suffix }
			</Stack>
		</WCItem>
	);
}
