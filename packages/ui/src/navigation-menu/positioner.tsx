import { NavigationMenu as _NavigationMenu } from '@base-ui/react/navigation-menu';
import clsx from 'clsx';
import { useMergeRefs } from '@wordpress/compose';
import { forwardRef, useCallback, useRef, useState } from '@wordpress/element';
import { ITEM_POPUP_POSITIONER_PROPS } from '../form/primitives/constants';
import resetStyles from '../utils/css/resets.module.css';
import { useNavigationMenuContext } from './context';
import styles from './style.module.scss';
import type { PositionerProps } from './types';

type AlignOffsetFunction = Exclude<
	PositionerProps[ 'alignOffset' ],
	number | undefined
>;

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

// The distance from the popup's edge to its first item: the popup border and
// the content padding. Read while positioning, once the content is rendered.
function getItemInset( positioner: HTMLDivElement | null ) {
	const popup = positioner?.querySelector( `.${ styles.surface }` );
	const content = popup?.querySelector( `.${ styles.content }` );

	if ( ! popup || ! content ) {
		return 0;
	}

	return (
		( parseFloat( getComputedStyle( popup ).borderBlockStartWidth ) || 0 ) +
		( parseFloat( getComputedStyle( content ).paddingBlockStart ) || 0 )
	);
}

// Nested flyouts open beside their trigger and overlap the parent popup's
// padding. Top-level flyouts open below a horizontal menu and beside a
// vertical one, so they never cover the items that follow.
function getDefaultProps(
	depth: number,
	orientation: 'horizontal' | 'vertical'
) {
	if ( depth > 0 ) {
		return {
			...ITEM_POPUP_POSITIONER_PROPS,
			side: 'inline-end' as const,
			sideOffset: -4,
		};
	}

	return {
		...ITEM_POPUP_POSITIONER_PROPS,
		side:
			orientation === 'vertical'
				? ( 'inline-end' as const )
				: ( 'bottom' as const ),
	};
}

/**
 * Positions a flyout against its active Trigger.
 */
const Positioner = forwardRef< HTMLDivElement, PositionerProps >(
	function NavigationMenuPositioner(
		{
			align,
			alignOffset,
			arrowPadding,
			className,
			collisionPadding,
			side,
			sideOffset,
			...props
		},
		ref
	) {
		const { depth, orientation } = useNavigationMenuContext();
		const { arrowPadding: measuredArrowPadding, measureRef } =
			useArrowPadding();
		const positionerRef = useRef< HTMLDivElement >( null );
		const mergedRef = useMergeRefs( [ ref, positionerRef, measureRef ] );
		const defaultProps = getDefaultProps( depth, orientation );
		// A flyout that opens to the side moves up by its item inset, so its
		// first item lines up with the trigger, as Menu submenus do.
		const sideAlignOffset = useCallback< AlignOffsetFunction >(
			( { side: placedSide, align: placedAlign } ) =>
				placedSide !== 'top' &&
				placedSide !== 'bottom' &&
				placedAlign === 'start'
					? -getItemInset( positionerRef.current )
					: 0,
			[]
		);

		return (
			<_NavigationMenu.Positioner
				align={ align ?? defaultProps.align }
				alignOffset={ alignOffset ?? sideAlignOffset }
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
