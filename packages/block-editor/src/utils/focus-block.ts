import {
	focus,
	isFormElement,
	isTextField,
	placeCaretAtHorizontalEdge,
} from '@wordpress/dom';
import { isInsideRootBlock } from './dom';

/**
 * Moves focus into a block: its first field, or its wrapper as a fallback.
 *
 * @param blockElement Block wrapper element.
 */
export function focusBlock( blockElement: HTMLElement ) {
	const target =
		focus.tabbable
			.find( blockElement )
			.find( ( node ) => isTextField( node ) ) || blockElement;

	// Nested blocks manage their own focus.
	if ( ! isInsideRootBlock( blockElement, target ) ) {
		blockElement.focus();
		return;
	}

	if ( ! blockElement.getAttribute( 'contenteditable' ) ) {
		const focusElement = focus.tabbable.findNext( blockElement );
		if (
			focusElement &&
			isInsideRootBlock( blockElement, focusElement ) &&
			isFormElement( focusElement )
		) {
			focusElement.focus();
			return;
		}
	}

	placeCaretAtHorizontalEdge( target, false );
}
