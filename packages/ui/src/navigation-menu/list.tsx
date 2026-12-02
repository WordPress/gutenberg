import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import itemLayoutStyles from './item-layout/style.module.css';
import {
	useFlyoutPlacementValidation,
	useNavigationMenuContext,
} from './context';
import styles from './style.module.scss';
import type { ListProps } from './types';

/**
 * Contains a semantic list of navigation items.
 */
const List = forwardRef< HTMLUListElement, ListProps >(
	function NavigationMenuList( { className, ...props }, ref ) {
		const { depth, orientation } = useNavigationMenuContext();
		useFlyoutPlacementValidation();

		return (
			<_NavigationMenu.List
				ref={ ref }
				className={ clsx(
					defenseStyles.ul,
					resetStyles[ 'box-sizing' ],
					styles.list,
					styles[ `list--${ orientation }` ],
					depth === 0 && styles[ 'list--top-level' ],
					orientation === 'vertical' &&
						itemLayoutStyles[ 'alignment-group' ],
					className
				) }
				{ ...props }
			/>
		);
	}
);

export { List };
