import type { ComponentProps } from '../../../utils/types';

export type KnobProps = Omit<
	ComponentProps< 'div' >,
	'children' | 'defaultValue'
> & {
	/**
	 * The angle the dial points to, in degrees (controlled). Zero points up,
	 * and the angle increases clockwise. The dial shows any value within one
	 * turn, so 450 points where 90 does.
	 *
	 * Pass `null` when no angle is set. The dial then shows a hollow dot
	 * pointing up.
	 *
	 * To render an uncontrolled dial, use the `defaultValue` prop instead.
	 */
	value?: number | null;
	/**
	 * The angle the dial initially points to, in degrees (uncontrolled).
	 * Without it, no angle is set.
	 */
	defaultValue?: number;
	/**
	 * Called with the new angle when the user presses or drags the dial. The
	 * angle is a whole number of degrees from 0 to 359. The dial does not
	 * report `null` today, but may in the future.
	 */
	onValueChange?: ( value: number | null ) => void;
	/**
	 * Whether the dial ignores the pointer.
	 *
	 * @default false
	 */
	disabled?: boolean;
};
