import { useEffect, useRef } from '@wordpress/element';
import {
	focus,
	isFormElement,
	isTextField,
	placeCaretAtHorizontalEdge,
} from '@wordpress/dom';
import { useSelect } from '@wordpress/data';
import { isInsideRootBlock } from '../../../utils/dom';
import { store as blockEditorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

/**
 * Transitions focus to the block or inner tabbable when the block becomes
 * selected and an initial position is set.
 *
 * @param options                 Options.
 * @param options.clientId        Block client ID.
 * @param options.initialPosition Where to place the caret, `true` to focus the block.
 *
 * @return React ref with the block element.
 */
export function useFocusFirstElement( {
	clientId,
	initialPosition,
}: {
	clientId: string;
	initialPosition?: number | boolean | null;
} ) {
	const ref = useRef< HTMLElement >( null );
	const isFirstRunRef = useRef( true );
	const { isBlockSelected, isMultiSelecting, isZoomOut, getSelectionStart } =
		unlock( useSelect( blockEditorStore ) );

	useEffect( () => {
		const isFirstRun = isFirstRunRef.current;
		isFirstRunRef.current = false;

		// Check if the block is still selected at the time this effect runs.
		if (
			! isBlockSelected( clientId ) ||
			isMultiSelecting() ||
			isZoomOut()
		) {
			return;
		}

		if ( initialPosition === undefined || initialPosition === null ) {
			return;
		}

		if ( ! ref.current ) {
			return;
		}

		const { ownerDocument } = ref.current;

		// Do not focus the block if it already contains the active element.
		// A loaded document has an active element, the body at least.
		if ( isInsideRootBlock( ref.current, ownerDocument.activeElement! ) ) {
			return;
		}

		if ( initialPosition === true ) {
			ref.current.focus();
			return;
		}

		// Find all tabbables within node.
		const textInputs = focus.tabbable
			.find( ref.current )
			.filter( ( node ) => isTextField( node ) );

		// If reversed (e.g. merge via backspace), use the last in the set of
		// tabbables.
		const isReverse = -1 === initialPosition;
		const target =
			textInputs[ isReverse ? textInputs.length - 1 : 0 ] || ref.current;

		if ( ! isInsideRootBlock( ref.current, target ) ) {
			ref.current.focus();
			return;
		}

		// Check to see if element is focussable before a generic caret insert.
		if ( ! ref.current.getAttribute( 'contenteditable' ) ) {
			const focusElement = focus.tabbable.findNext( ref.current );
			// Make sure focusElement is valid, contained in the same block, and a form field.
			if (
				focusElement &&
				isInsideRootBlock( ref.current, focusElement ) &&
				isFormElement( focusElement )
			) {
				focusElement.focus();
				return;
			}
		}
		// Do not place a caret when the target already contains one:
		// while a focused editing host contains the target (the block
		// supports `editableRoot`), the caret can be inside it without the
		// target holding focus. Only a caret the rich text synchronized to
		// the store (offsets present) is deliberate; a leftover one yields
		// to an explicitly requested edge position (initialPosition -1).
		// Only HTML elements are focused in the editor.
		const activeElement = ownerDocument.activeElement as HTMLElement | null;
		// A rendered block's document has a window with a selection.
		const selection = ownerDocument.defaultView!.getSelection()!;
		const { clientId: selectionClientId, offset } = getSelectionStart();
		const hasCaret =
			activeElement?.isContentEditable &&
			activeElement.contains( target ) &&
			!! selection.anchorNode &&
			target.contains( selection.anchorNode );
		const isDeliberate =
			initialPosition === 0 ||
			( offset !== undefined && selectionClientId === clientId );

		if ( hasCaret && isDeliberate ) {
			// The caret is in place, but the editing host's document may not
			// have focus: an iframed canvas keeps the host as its active
			// element while focus is in the parent document, for example on
			// a toolbar button. For a block that just mounted, such as one
			// `insertBlocks()` added, the caret only arrived with the block,
			// so focus the host, which keeps the caret. A block that was
			// already there had the caret before, and focus stays where it
			// is, as it does without an editing host. Without
			// preventScroll, focusing the host scrolls the viewport to the
			// top of the host.
			if ( isFirstRun && ! ownerDocument.hasFocus() ) {
				activeElement.focus( { preventScroll: true } );
			}
			return;
		}

		placeCaretAtHorizontalEdge( target, isReverse );
	}, [ initialPosition, clientId ] );

	return ref;
}
