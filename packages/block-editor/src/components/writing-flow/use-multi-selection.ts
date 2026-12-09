import { useRefEffect } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import type { SelectFunction } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { setContentEditableWrapper } from './utils';
import { unlock } from '../../lock-unlock';

function selector( select: SelectFunction ) {
	const {
		isMultiSelecting,
		getMultiSelectedBlockClientIds,
		hasMultiSelection,
		getSelectedBlockClientId,
		getSelectedBlocksInitialCaretPosition,
		__unstableIsFullySelected,
		hasPerBlockMultiSelection,
	} = unlock( select( blockEditorStore ) );

	return {
		isMultiSelecting: isMultiSelecting(),
		multiSelectedBlockClientIds: getMultiSelectedBlockClientIds(),
		hasMultiSelection: hasMultiSelection(),
		selectedBlockClientId: getSelectedBlockClientId(),
		initialPosition: getSelectedBlocksInitialCaretPosition(),
		isFullSelection: __unstableIsFullySelected(),
		hasPerBlockMultiSelection: hasPerBlockMultiSelection(),
	};
}

export default function useMultiSelection() {
	const {
		initialPosition,
		isMultiSelecting,
		multiSelectedBlockClientIds,
		hasMultiSelection,
		selectedBlockClientId,
		isFullSelection,
		hasPerBlockMultiSelection,
	} = useSelect( selector, [] );

	/**
	 * When the component updates, and there is multi selection, we need to
	 * select the entire block contents.
	 */
	return useRefEffect< HTMLElement >(
		( node ) => {
			const { ownerDocument } = node;
			const { defaultView } = ownerDocument;

			// Allow initialPosition to bypass focus behavior. This is useful
			// for the list view or other areas where we don't want to transfer
			// focus to the editor canvas.
			if ( initialPosition === undefined || initialPosition === null ) {
				// A List View selection must not leave an old native range marking
				// intervening blocks, but must not take focus from List View either.
				const nativeSelection = defaultView!.getSelection();
				if (
					hasPerBlockMultiSelection &&
					nativeSelection?.anchorNode &&
					node.contains( nativeSelection.anchorNode )
				) {
					nativeSelection.removeAllRanges();
				}
				return;
			}

			if ( ! hasMultiSelection || isMultiSelecting ) {
				return;
			}

			const { length } = multiSelectedBlockClientIds;

			if ( length < 2 ) {
				return;
			}

			// A text selection across blocks needs the wrapper as the editing
			// host, also when it is set from the store, as after undo. The
			// fields at either end put the native selection in place.
			if ( ! isFullSelection ) {
				if ( node.contains( ownerDocument.activeElement ) ) {
					setContentEditableWrapper( node, true );
				}
				return;
			}

			// Allow cross contentEditable selection by temporarily making
			// all content editable. We can't rely on using the store and
			// React because re-rending happens too slowly. We need to be
			// able to select across instances immediately.
			// For some browsers, like Safari, it is important that focus
			// happens BEFORE selection removal.
			setContentEditableWrapper( node, true );

			// A mounted element's window has a selection.
			defaultView!.getSelection()!.removeAllRanges();
		},
		[
			hasMultiSelection,
			isMultiSelecting,
			multiSelectedBlockClientIds,
			selectedBlockClientId,
			initialPosition,
			isFullSelection,
			hasPerBlockMultiSelection,
		]
	);
}
