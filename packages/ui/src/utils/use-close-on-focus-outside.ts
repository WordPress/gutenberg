import type { RefObject } from 'react';
import { __experimentalUseFocusOutside as useFocusOutside } from '@wordpress/compose';
import { useRef, useState } from '@wordpress/element';

/**
 * Closes an open popup when focus moves outside it and its trigger, also into
 * an iframe such as the editor canvas. Presses inside an iframe never reach
 * Base UI's outside press listeners: https://github.com/mui/base-ui/issues/5410.
 *
 * Spread `rootProps` onto the Base UI root, and `wrapperProps` onto an element
 * around it.
 *
 * @param props              Root props.
 * @param props.actionsRef   Consumer actions ref, if any.
 * @param props.defaultOpen  Initial open state when uncontrolled.
 * @param props.onOpenChange Consumer open change handler.
 * @param props.open         Open state when controlled.
 */
export function useCloseOnFocusOutside<
	TActions extends { close: () => void },
	TDetails extends { isCanceled: boolean },
>( {
	actionsRef,
	defaultOpen,
	onOpenChange,
	open,
}: {
	actionsRef?: RefObject< TActions | null >;
	defaultOpen?: boolean;
	onOpenChange?: ( open: boolean, eventDetails: TDetails ) => void;
	open?: boolean;
} ) {
	const ownActionsRef = useRef< TActions | null >( null );
	const resolvedActionsRef = actionsRef ?? ownActionsRef;
	const [ uncontrolledOpen, setUncontrolledOpen ] = useState(
		defaultOpen ?? false
	);
	const isOpen = open ?? uncontrolledOpen;
	const focusOutsideProps = useFocusOutside(
		isOpen ? () => resolvedActionsRef.current?.close() : undefined
	);

	return {
		wrapperProps: {
			...focusOutsideProps,
			style: { display: 'contents' },
		},
		rootProps: {
			actionsRef: resolvedActionsRef,
			onOpenChange( nextOpen: boolean, eventDetails: TDetails ) {
				onOpenChange?.( nextOpen, eventDetails );
				if ( ! eventDetails.isCanceled ) {
					setUncontrolledOpen( nextOpen );
				}
			},
		},
	};
}
