import { mergeProps, useRender } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useState } from '@wordpress/element';
import defenseStyles from '../../../utils/css/global-css-defense.module.css';
import resetStyles from '../../../utils/css/resets.module.css';
import type { KnobProps } from './types';
import styles from './style.module.scss';

/*
 * Notes for maintainers.
 *
 * API: the value props follow Base UI's `NumberField`. A number makes the dial
 * controlled, `null` makes it controlled with no angle, and `undefined` makes
 * it uncontrolled. `onValueChange` is typed to receive `null`, although the
 * dial reports only numbers today, so that a future gesture can clear the
 * value without a breaking type change. Add new features as optional props
 * whose default keeps the current behavior.
 *
 * Scope: the dial is pointer-only and hidden from assistive technology. The
 * input beside it gives keyboard and screen reader access. On purpose, the
 * dial does not handle:
 * - keyboard input, ranges, or counting turns;
 * - a value or unit change during a drag;
 * - a pen that touches down again while its barrel button is held;
 * - the element being removed or replaced during a drag.
 */

const VIEW_SIZE = 40;
const DOT_OFFSET = 10;
const DOT_RADIUS = 4;

function wrap( degrees: number ) {
	return ( ( degrees % 360 ) + 360 ) % 360;
}

// The whole-degree angle from the center of the dial to the pointer, measured
// clockwise from the top.
function getPointerAngle( event: React.PointerEvent< HTMLElement > ) {
	const { left, top, width, height } =
		event.currentTarget.getBoundingClientRect();
	const x = event.clientX - left - width / 2;
	const y = event.clientY - top - height / 2;
	return wrap( Math.round( ( Math.atan2( x, -y ) * 180 ) / Math.PI ) );
}

/**
 * A dial that shows and sets a direction around a full circle. Use it beside
 * an input that edits the same value: the dial responds to the pointer only.
 */
export const Knob = forwardRef< HTMLDivElement, KnobProps >(
	function UnforwardedKnob(
		{
			value,
			defaultValue,
			onValueChange,
			disabled = false,
			className,
			render,
			...restProps
		},
		ref
	) {
		const [ uncontrolledValue, setUncontrolledValue ] = useState<
			number | null
		>( defaultValue ?? null );
		const current = value === undefined ? uncontrolledValue : value;
		const isUnset = current === null;
		const angle = isUnset ? 0 : wrap( current );

		function select( event: React.PointerEvent< HTMLDivElement > ) {
			const next = getPointerAngle( event );
			if ( ! isUnset && next === Math.round( angle ) % 360 ) {
				return;
			}
			if ( value === undefined ) {
				setUncontrolledValue( next );
			}
			onValueChange?.( next );
		}

		return useRender( {
			defaultTagName: 'div',
			render,
			ref,
			// Sets `data-disabled` and `data-unset` on the element.
			state: { disabled, unset: isUnset },
			props: mergeProps< 'div' >( restProps, {
				className: clsx(
					defenseStyles.div,
					resetStyles[ 'box-sizing' ],
					styles.root,
					className
				),
				'aria-hidden': true,
				onPointerDown( event: React.PointerEvent< HTMLDivElement > ) {
					if ( disabled || ! event.isPrimary || event.button !== 0 ) {
						return;
					}
					event.currentTarget.setPointerCapture( event.pointerId );
					select( event );
				},
				onPointerMove( event: React.PointerEvent< HTMLDivElement > ) {
					if (
						! disabled &&
						event.currentTarget.hasPointerCapture( event.pointerId )
					) {
						select( event );
					}
				},
				children: (
					<svg viewBox={ `0 0 ${ VIEW_SIZE } ${ VIEW_SIZE }` }>
						<circle
							className={ styles.outline }
							cx={ VIEW_SIZE / 2 }
							cy={ VIEW_SIZE / 2 }
							r={ VIEW_SIZE / 2 - 0.5 }
						/>
						<circle
							className={ styles.indicator }
							cx={ VIEW_SIZE / 2 }
							cy={ VIEW_SIZE / 2 - DOT_OFFSET }
							r={ isUnset ? DOT_RADIUS - 1 : DOT_RADIUS }
							transform={ `rotate(${ angle } ${ VIEW_SIZE / 2 } ${
								VIEW_SIZE / 2
							})` }
						/>
					</svg>
				),
			} ),
		} );
	}
);
