import { Select as _Select } from '@base-ui/react/select';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { Portal } from './portal';
import { Positioner } from './positioner';
import { renderSlotWithChildren } from '../../../utils/render-slot-with-children';
import itemPopupStyles from '../../../utils/css/item-popup.module.scss';
import { getItemPopupWidthClassName } from '../../../utils/css/item-popup';
import type { SelectPopupProps } from './types';
import styles from './style.module.css';
import { useFocusOutsideProps } from '../../../utils/use-close-on-focus-outside';

export const Popup = forwardRef< HTMLDivElement, SelectPopupProps >(
	function UnforwardedPopup(
		{ className, portal, positioner, width, children, ...restProps },
		ref
	) {
		const popupContent = (
			<_Select.Popup
				ref={ ref }
				className={ clsx(
					itemPopupStyles.popup,
					getItemPopupWidthClassName( width ),
					className
				) }
				{ ...useFocusOutsideProps( restProps ) }
			>
				<_Select.List
					className={ clsx(
						itemPopupStyles[ 'list-chrome' ],
						itemPopupStyles[ 'list-scroller' ],
						styles.list
					) }
				>
					{ children }
				</_Select.List>
			</_Select.Popup>
		);

		const positionedPopup = renderSlotWithChildren(
			positioner,
			<Positioner />,
			popupContent
		);

		return renderSlotWithChildren( portal, <Portal />, positionedPopup );
	}
);
