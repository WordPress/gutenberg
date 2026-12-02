import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import { ItemChevron } from './item-layout';
import { useNavigationMenuContext } from './context';
import styles from './style.module.scss';

/**
 * Renders a Trigger's decorative directional chevron.
 */
export function Icon() {
	const { orientation } = useNavigationMenuContext();

	return (
		<_NavigationMenu.Icon className={ styles.icon }>
			<ItemChevron
				direction={
					orientation === 'horizontal' ? 'block-end' : 'inline-end'
				}
				rotateOnOpen={ orientation === 'horizontal' }
			/>
		</_NavigationMenu.Icon>
	);
}
