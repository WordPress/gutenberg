import clsx from 'clsx';
import type { ReactNode } from 'react';
import {
	FlexBlock,
	__experimentalItem as WCItem,
	__experimentalHStack as HStack,
	Icon as WCIcon,
} from '@wordpress/components';
import { useEffect, useRef } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import { chevronRightSmall, chevronLeftSmall } from '@wordpress/icons';
import { wrapIcon } from '../items';
import type { IconType } from '../../../store/types';
import styles from '../navigation-item/style.module.scss';

interface DrilldownItemProps {
	/**
	 * Optional CSS class name.
	 */
	className?: string;
	/**
	 * Identifier of the navigation item.
	 */
	id: string;
	/**
	 * Icon to display with the navigation item.
	 */
	icon?: IconType;
	/**
	 * Whether to show placeholder icons for alignment.
	 */
	shouldShowPlaceholder?: boolean;
	/**
	 * Content to display inside the navigation item.
	 */
	children: ReactNode;
	/**
	 * Whether to move focus to the item when it mounts.
	 */
	focusOnMount?: boolean;
	/**
	 * Function to handle sidebar navigation when the item is clicked.
	 */
	onNavigate: ( {
		id,
		direction,
	}: {
		id?: string;
		direction: 'forward' | 'backward';
	} ) => void;
}

export default function DrilldownItem( {
	className,
	id,
	icon,
	shouldShowPlaceholder = true,
	children,
	focusOnMount,
	onNavigate,
}: DrilldownItemProps ) {
	const ref = useRef< HTMLDivElement >( null );

	// Each screen mounts its own items, so this runs once per navigation.
	useEffect( () => {
		if ( focusOnMount ) {
			ref.current?.focus();
		}
	}, [ focusOnMount ] );

	const handleClick = ( e: React.MouseEvent ) => {
		e.preventDefault();
		onNavigate( { id, direction: 'forward' } );
	};

	return (
		<WCItem
			ref={ ref }
			className={ clsx( styles.item, className ) }
			onClick={ handleClick }
		>
			<HStack
				justify="flex-start"
				spacing={ 2 }
				style={ { flexGrow: '1' } }
			>
				{ wrapIcon( icon, shouldShowPlaceholder ) }
				<FlexBlock>{ children }</FlexBlock>
				<WCIcon
					icon={ isRTL() ? chevronLeftSmall : chevronRightSmall }
				/>
			</HStack>
		</WCItem>
	);
}
