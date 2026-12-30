import {
	privateApis as composePrivateApis,
	useRefEffect,
} from '@wordpress/compose';
import { unlock } from '../../lock-unlock';

const { subscribeDelegatedListener } = unlock( composePrivateApis );

/**
 * Prevents focus from being captured by an editable element when clicking
 * _outside_ around it. This may happen when the parent element is flex.
 * @see https://github.com/WordPress/gutenberg/pull/65857
 * @see https://github.com/WordPress/gutenberg/pull/66402
 *
 * @return Ref callback for the writing flow element.
 */
export default function usePreventFocusCapture() {
	return useRefEffect< HTMLElement >( ( node ) => {
		// A rendered element's document has a window.
		const defaultView = node.ownerDocument.defaultView!;
		// The editable elements made non editable by the current press.
		const elements = new Set< HTMLElement >();
		// The blocks around the pressed block, with the tabindex they had.
		const tabIndexes = new Map< HTMLElement, string >();

		function onPointerDown( event: PointerEvent ) {
			const target = event.target as Element;
			// Abort if the event is default prevented, we will not get a pointer up event.
			if ( event.defaultPrevented ) {
				return;
			}
			// Only relevant when a parent block is pressed.
			if ( ! target.closest( '[data-block]' ) ) {
				return;
			}
			for ( const element of target.querySelectorAll< HTMLElement >(
				'[contenteditable="true"]'
			) ) {
				elements.add( element );
				defaultView.getSelection()!.removeAllRanges();
				element.setAttribute( 'contenteditable', 'false' );
			}
			// While the wrapper is the editing host, only the pressed block
			// may take focus from it. Firefox would focus the nearest
			// focusable element around it, such as a group block.
			let element = target
				.closest( '[data-block]' )
				?.parentElement?.closest< HTMLElement >( '[tabindex]' );
			while ( element && element !== node && element.isContentEditable ) {
				// The selector matched the attribute.
				tabIndexes.set( element, element.getAttribute( 'tabindex' )! );
				element.removeAttribute( 'tabindex' );
				element =
					element.parentElement?.closest< HTMLElement >(
						'[tabindex]'
					);
			}
		}

		function onPointerUp() {
			for ( const element of elements ) {
				element.setAttribute( 'contenteditable', 'true' );
				// Safari may still have placed a caret in the element.
				const selection = defaultView.getSelection()!;
				if (
					selection.isCollapsed &&
					element.contains( selection.anchorNode )
				) {
					selection.removeAllRanges();
				}
			}
			elements.clear();
			for ( const [ element, tabIndex ] of tabIndexes ) {
				// Keep a tabindex that other code set during the press.
				if ( ! element.hasAttribute( 'tabindex' ) ) {
					element.setAttribute( 'tabindex', tabIndex );
				}
			}
			tabIndexes.clear();
		}

		// Only presses in this canvas. The shared document listener runs after
		// React's, so `defaultPrevented` is already known.
		const unsubscribePointerDown = subscribeDelegatedListener(
			node,
			'pointerdown',
			onPointerDown as EventListener
		);
		// Restore in the capture phase, so a listener that stops
		// propagation can't leave the canvas changed.
		const unsubscribePointerUp = subscribeDelegatedListener(
			defaultView,
			'pointerup',
			onPointerUp,
			true
		);
		const unsubscribePointerCancel = subscribeDelegatedListener(
			defaultView,
			'pointercancel',
			onPointerUp,
			true
		);
		return () => {
			unsubscribePointerDown();
			unsubscribePointerUp();
			unsubscribePointerCancel();
		};
	}, [] );
}
