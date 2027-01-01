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
	const { isBlockSelected, isMultiSelecting, isZoomOut, getSelectionStart } =
		unlock( useSelect( blockEditorStore ) );

	useEffect( () => {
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

		const {
			clientId: selectionClientId,
			attributeKey,
			offset,
		} = getSelectionStart();

		// A caret the store holds in one of this block's fields, such as
		// one an undo restores, goes to that field rather than to the
		// first one.
		const selectedInput =
			selectionClientId === clientId && attributeKey
				? textInputs.find(
						( node ) =>
							node.dataset.wpBlockAttributeKey === attributeKey
					)
				: undefined;

		// If reversed (e.g. merge via backspace), use the last in the set of
		// tabbables.
		const isReverse = -1 === initialPosition;
		const target =
			selectedInput ||
			textInputs[ isReverse ? textInputs.length - 1 : 0 ] ||
			ref.current;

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

		// A caret the store holds in this block, such as one an undo or a
		// redo restores, goes back where it was: the field applies it itself
		// when it takes focus, and placing a caret at the start would
		// replace it. An edge position of -1 still wins over a leftover
		// caret, as below.
		if (
			initialPosition === 0 &&
			offset !== undefined &&
			selectionClientId === clientId &&
			target.isContentEditable &&
			! (
				activeElement?.isContentEditable &&
				activeElement.contains( target )
			)
		) {
			target.focus();
			return;
		}
		const hasCaret =
			activeElement?.isContentEditable &&
			activeElement.contains( target ) &&
			!! selection.anchorNode &&
			target.contains( selection.anchorNode );
		const isDeliberate =
			initialPosition === 0 ||
			( offset !== undefined && selectionClientId === clientId );

		if ( ! ( hasCaret && isDeliberate ) ) {
			placeCaretAtHorizontalEdge( target, isReverse );
		}
	}, [ initialPosition, clientId ] );

	return ref;
}
