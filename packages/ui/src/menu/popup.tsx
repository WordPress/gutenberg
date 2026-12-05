import { Menu as _Menu } from '@base-ui/react/menu';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { renderSlotWithChildren } from '../utils/render-slot-with-children';
import { getItemPopupWidthClassName } from '../utils/css/item-popup';
import styles from './style.module.scss';
import { Portal } from './portal';
import { Positioner } from './positioner';
import { useMenuContext } from './context';
import type { PopupProps } from './types';
import { useFocusOutsideProps } from '../utils/use-close-on-focus-outside';

/**
 * Renders the floating menu popup.
 */
const Popup = forwardRef< HTMLDivElement, PopupProps >( function MenuPopup(
	{ children, className, portal, positioner, width = 'sm', ...props },
	ref
) {
	const { isSubmenu } = useMenuContext();

	const popupContent = (
		<_Menu.Popup
			ref={ ref }
			className={ clsx(
				styles.popup,
				getItemPopupWidthClassName( width ),
				isSubmenu ? styles[ 'is-submenu' ] : styles[ 'is-root' ],
				className
			) }
			{ ...useFocusOutsideProps( props ) }
		>
			<div
				/*
				 * `styles.list` provides the alignment scope for items
				 * that are not inside an explicit Menu.Group.
				 */
				className={ styles.list }
			>
				{ children }
			</div>
		</_Menu.Popup>
	);

	const positionedPopup = renderSlotWithChildren(
		positioner,
		<Positioner />,
		popupContent
	);

	return renderSlotWithChildren( portal, <Portal />, positionedPopup );
} );

export { Popup };
