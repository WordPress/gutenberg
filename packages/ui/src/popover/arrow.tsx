import { forwardRef } from '@wordpress/element';
import type { ArrowProps } from './types';

/**
 * Renders nothing. Popovers no longer show an arrow.
 *
 * @deprecated Popovers no longer show an arrow, so this component renders
 * nothing. Remove it from `Popover.Popup`.
 */
const Arrow = forwardRef< HTMLDivElement, ArrowProps >(
	function PopoverArrow() {
		return null;
	}
);

export { Arrow };
