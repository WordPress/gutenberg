import { useEffect } from '@wordpress/element';
import { usePrevious } from '@wordpress/compose';
import type { RefObject } from 'react';

// How long focus is waited for once Back appears. Navigating takes the button
// that led here away with the page it was on, which happens in the same moment
// as Back appearing, but not always first.
const ARRIVAL_TIMEOUT = 1000;
const ARRIVAL_INTERVAL = 50;

/**
 * Whether focus has nowhere to be: on the document's body, or on the canvas's
 * frame with nothing in it focused.
 *
 * @param ownerDocument The document the document bar is in.
 * @return Whether moving focus would take it from nothing.
 */
function isFocusLost( ownerDocument: Document ) {
	const active = ownerDocument.activeElement;
	if ( ! active || active === ownerDocument.body ) {
		return true;
	}
	if ( active instanceof HTMLIFrameElement ) {
		const inner = active.contentDocument?.activeElement;
		return ! inner || inner === active.contentDocument?.body;
	}
	return false;
}

/**
 * Moves focus to Back when it appears and focus is left with nowhere to be, as
 * when a button on the page, such as one that opens a template part, takes the
 * user to another entity and the page goes with it. Back is the one way back
 * out, so it is where the user is. Back can also appear with the editor itself,
 * which some entities open in, such as a synced pattern.
 *
 * Focus that is somewhere, such as on the button that opened a pattern for
 * editing in place, is left where it is.
 *
 * @param hasBackButton Whether Back is shown.
 * @param backRef       The Back button.
 */
export default function useFocusBackOnArrival(
	hasBackButton: boolean,
	backRef: RefObject< HTMLElement | null >
) {
	// Undefined on the first render. Read while rendering, so an effect that
	// runs again for the same render, as in strict mode, sees the same value.
	const hadBackButton = usePrevious( hasBackButton );

	useEffect( () => {
		if ( ! hasBackButton || hadBackButton ) {
			return;
		}

		/*
		 * Back appears either here, or with an editor of its own, which some
		 * entities open in. Opening with it shown also happens when a page is
		 * loaded with it, and focus is only moved there once the user has been
		 * using the page, so a page load never takes focus anywhere.
		 */
		const isMount = hadBackButton === undefined;
		if (
			isMount &&
			! (
				window.navigator as Navigator & {
					userActivation?: { hasBeenActive: boolean };
				}
			 ).userActivation?.hasBeenActive
		) {
			return;
		}

		let elapsed = 0;
		const interval = setInterval( () => {
			elapsed += ARRIVAL_INTERVAL;
			const back = backRef.current;
			if ( back && isFocusLost( back.ownerDocument ) ) {
				clearInterval( interval );
				back.focus();
			} else if ( elapsed >= ARRIVAL_TIMEOUT ) {
				clearInterval( interval );
			}
		}, ARRIVAL_INTERVAL );

		return () => clearInterval( interval );
		// Only a change to whether Back is shown starts this again.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ hasBackButton, backRef ] );
}
