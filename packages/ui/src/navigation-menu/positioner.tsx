import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import clsx from 'clsx';
import { useMergeRefs } from '@wordpress/compose';
import { forwardRef, useCallback, useState } from '@wordpress/element';
import { ITEM_POPUP_POSITIONER_PROPS } from '../form/primitives/constants';
import resetStyles from '../utils/css/resets.module.css';
import { useNavigationMenuContext } from './context';
import styles from './style.module.scss';
import type { PositionerProps } from './types';

// Keeps the arrow off the popup's rounded corners. Base UI marks an arrow that
// this padding stops from reaching the trigger as uncentered, which hides it.
function useArrowPadding() {
	const [ arrowPadding, setArrowPadding ] = useState< number >();
	const measureRef = useCallback( ( node: HTMLDivElement | null ) => {
		const popup = node?.querySelector( `.${ styles.surface }` );

		if ( ! popup ) {
			return;
		}

		const radius = parseFloat(
			getComputedStyle( popup ).borderStartStartRadius
		);
		setArrowPadding( Number.isNaN( radius ) ? undefined : radius );
	}, [] );

	return { arrowPadding, measureRef };
}

/**
 * Positions a flyout against its active Trigger.
 */
const Positioner = forwardRef< HTMLDivElement, PositionerProps >(
	function NavigationMenuPositioner(
		{
			align,
			arrowPadding,
			className,
			collisionPadding,
			side,
			sideOffset,
			...props
		},
		ref
	) {
		const { depth } = useNavigationMenuContext();
		const { arrowPadding: measuredArrowPadding, measureRef } =
			useArrowPadding();
		const mergedRef = useMergeRefs( [ ref, measureRef ] );
		const defaultProps =
			depth > 0
				? {
						...ITEM_POPUP_POSITIONER_PROPS,
						side: 'inline-end' as const,
						sideOffset: -4,
					}
				: { ...ITEM_POPUP_POSITIONER_PROPS, side: 'bottom' as const };

		return (
			<_NavigationMenu.Positioner
				align={ align ?? defaultProps.align }
				arrowPadding={ arrowPadding ?? measuredArrowPadding }
				className={ clsx(
					resetStyles[ 'box-sizing' ],
					styles.positioner,
					className
				) }
				collisionPadding={
					collisionPadding ?? defaultProps.collisionPadding
				}
				ref={ mergedRef }
				side={ side ?? defaultProps.side }
				sideOffset={ sideOffset ?? defaultProps.sideOffset }
				{ ...props }
			/>
		);
	}
);

export { Positioner };
