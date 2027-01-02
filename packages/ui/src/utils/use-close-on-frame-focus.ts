import type { RefObject } from 'react';
import { useEffect, useRef, useState } from '@wordpress/element';

/**
 * Closes an open popup when focus moves into an iframe, such as the editor
 * canvas. Presses inside an iframe never reach Base UI's outside press
 * listeners: https://github.com/mui/base-ui/issues/5410.
 *
 * Spread the returned props onto the Base UI root.
 *
 * @param props              Root props.
 * @param props.actionsRef   Consumer actions ref, if any.
 * @param props.defaultOpen  Initial open state when uncontrolled.
 * @param props.onOpenChange Consumer open change handler.
 * @param props.open         Open state when controlled.
 */
export function useCloseOnFrameFocus<
	TActions extends { close: () => void },
	TDetails extends {
		event: Event;
		isCanceled: boolean;
		trigger: Element | undefined;
	},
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
	const openerRef = useRef< Element | null >( null );
	const [ uncontrolledOpen, setUncontrolledOpen ] = useState(
		defaultOpen ?? false
	);
	const isOpen = open ?? uncontrolledOpen;

	useEffect( () => {
		if ( ! isOpen ) {
			return;
		}
		let timeout: ReturnType< typeof setTimeout >;
		// The window blurs while its document keeps focus only when focus
		// moves into a child frame, not when the user leaves the window.
		function closeOnFrameFocus() {
			if ( ! document.hasFocus() ) {
				return;
			}
			// The frame's active element is only set after the blur.
			timeout = setTimeout( () => {
				const opener = openerRef.current;
				if (
					! opener?.contains( opener.ownerDocument.activeElement )
				) {
					resolvedActionsRef.current?.close();
				}
			} );
		}
		window.addEventListener( 'blur', closeOnFrameFocus );
		return () => {
			clearTimeout( timeout );
			window.removeEventListener( 'blur', closeOnFrameFocus );
		};
	}, [ isOpen, resolvedActionsRef ] );

	return {
		actionsRef: resolvedActionsRef,
		onOpenChange( nextOpen: boolean, eventDetails: TDetails ) {
			onOpenChange?.( nextOpen, eventDetails );
			if ( ! eventDetails.isCanceled ) {
				// Combobox and Autocomplete inputs aren't reported as triggers.
				openerRef.current = nextOpen
					? ( eventDetails.trigger ??
						( eventDetails.event.target as Element | null ) )
					: null;
				setUncontrolledOpen( nextOpen );
			}
		},
	};
}
