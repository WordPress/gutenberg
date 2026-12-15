import { useRef } from '@wordpress/element';
import type { MouseEvent } from 'react';

/**
 * Returns the props for a button that toggles a popover which closes when
 * focus leaves it.
 *
 * Pressing the button moves focus out of the popover, which closes it before
 * the click is handled. A click that went by the current state would then
 * reopen it, so the click goes by the state at the time of the press.
 *
 * @param isOpen    Whether the popover is open.
 * @param setIsOpen Opens or closes the popover.
 *
 * @return Props to spread on the button.
 */
export default function usePopoverToggleProps(
	isOpen: boolean,
	setIsOpen: ( isOpen: boolean ) => void
) {
	const wasOpenOnPressRef = useRef( false );

	return {
		onMouseDown: () => {
			wasOpenOnPressRef.current = isOpen;
		},
		onClick: ( event: MouseEvent ) =>
			// Non-pointer activation has no press, and a `detail` of 0.
			setIsOpen(
				event.detail === 0 ? ! isOpen : ! wasOpenOnPressRef.current
			),
	};
}
