import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import clsx from 'clsx';
import {
	Children,
	forwardRef,
	isValidElement,
	useEffect,
} from '@wordpress/element';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import { ItemLayout, useItemLabel } from './item-layout';
import itemLayoutStyles from './item-layout/style.module.css';
import {
	useFlyoutPlacementValidation,
	useItemValidationContext,
	useNavigationMenuContext,
} from './context';
import { Icon } from './icon';
import styles from './style.module.scss';
import type { TriggerProps } from './types';

/**
 * Renders a disclosure button that opens the corresponding Content.
 */
const Trigger = forwardRef< HTMLButtonElement, TriggerProps >(
	function NavigationMenuTrigger(
		{
			active = false,
			children,
			className,
			prefix,
			suffix,
			'aria-describedby': ariaDescribedBy,
			'aria-label': ariaLabel,
			'aria-labelledby': ariaLabelledBy,
			...props
		},
		ref
	) {
		const { depth, orientation } = useNavigationMenuContext();
		useFlyoutPlacementValidation();
		const itemValidationContext = useItemValidationContext();
		const { labelId, suffixId, itemAriaProps } = useItemLabel( {
			'aria-describedby': ariaDescribedBy,
			'aria-label': ariaLabel,
			'aria-labelledby': ariaLabelledBy,
			suffix,
		} );
		const childArray = Children.toArray( children );
		const customIcon = childArray.find(
			( child ) => isValidElement( child ) && child.type === Icon
		);
		const contentChildren = customIcon
			? childArray.filter( ( child ) => child !== customIcon )
			: children;

		useEffect(
			() => itemValidationContext?.registerTrigger(),
			[ itemValidationContext ]
		);

		return (
			<_NavigationMenu.Trigger
				ref={ ref }
				className={ clsx(
					defenseStyles.button,
					resetStyles[ 'box-sizing' ],
					itemLayoutStyles.item,
					styles.interactive,
					styles[ `interactive--${ orientation }` ],
					depth === 0
						? styles[ 'interactive--top-level' ]
						: styles[ 'interactive--nested' ],
					className
				) }
				{ ...props }
				{ ...itemAriaProps }
				aria-current={ active ? 'true' : undefined }
				data-active={ active ? '' : undefined }
			>
				<ItemLayout
					labelId={ labelId }
					prefix={ prefix }
					suffix={ suffix }
					suffixId={ suffixId }
					trailing={ customIcon ?? <Icon /> }
				>
					{ contentChildren }
				</ItemLayout>
			</_NavigationMenu.Trigger>
		);
	}
);

export { Trigger };
