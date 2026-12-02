import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { PopupArrowSvg } from '../utils/popup-arrow-svg';
import styles from './style.module.scss';
import type { ArrowProps } from './types';

/**
 * Renders an optional arrow pointing toward the active Trigger.
 */
const Arrow = forwardRef< HTMLDivElement, ArrowProps >(
	function NavigationMenuArrow( { children, className, ...props }, ref ) {
		return (
			<_NavigationMenu.Arrow
				ref={ ref }
				className={ clsx( styles.arrow, className ) }
				{ ...props }
			>
				{ children ?? <PopupArrowSvg /> }
			</_NavigationMenu.Arrow>
		);
	}
);

export { Arrow };
