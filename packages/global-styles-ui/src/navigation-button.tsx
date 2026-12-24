import clsx from 'clsx';
import {
	Navigator,
	__experimentalItem as WCItem,
	FlexItem,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { IconWithCurrentColor } from './icon-with-current-color';

interface GenericNavigationButtonProps {
	className?: string;
	icon?: any;
	children: React.ReactNode;
	[ key: string ]: any;
}

function GenericNavigationButton( {
	className,
	icon,
	children,
	...props
}: GenericNavigationButtonProps ) {
	return (
		<WCItem
			{ ...props }
			className={ clsx(
				'global-styles-ui-navigation-button',
				className
			) }
		>
			{ icon && (
				<HStack justify="flex-start">
					<IconWithCurrentColor icon={ icon } size={ 24 } />
					<FlexItem>{ children }</FlexItem>
				</HStack>
			) }
			{ ! icon && children }
		</WCItem>
	);
}

interface NavigationButtonProps {
	path: string;
	icon?: any;
	children: React.ReactNode;
	[ key: string ]: any;
}

export function NavigationButtonAsItem( props: NavigationButtonProps ) {
	return <Navigator.Button as={ GenericNavigationButton } { ...props } />;
}
