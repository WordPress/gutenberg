import { useRefEffect } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import type { SelectFunction } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { setContentEditableWrapper } from './utils';

function selector( select: SelectFunction ) {
	const {
		isMultiSelecting,
		getMultiSelectedBlockClientIds,
		hasMultiSelection,
		getSelectedBlockClientId,
		getSelectedBlocksInitialCaretPosition,
		__unstableIsFullySelected,
	} = select( blockEditorStore );

	return {
		isMultiSelecting: isMultiSelecting(),
		multiSelectedBlockClientIds: getMultiSelectedBlockClientIds(),
		hasMultiSelection: hasMultiSelection(),
		selectedBlockClientId: getSelectedBlockClientId(),
		initialPosition: getSelectedBlocksInitialCaretPosition(),
		isFullSelection: __unstableIsFullySelected(),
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

			// Collapse the selection on the wrapper instead of removing all
			// ranges. When the page gains focus while the focused editing host
			// has no selection, Chromium places a caret at the start of the
			// host (see `WebViewImpl::SetPageFocus`), which is in the first
			// block and collapses the multi-selection. A caret on the wrapper
			// itself is in no block, so the store selection stays as it is.
			// A mounted element's window has a selection.
			defaultView!.getSelection()!.collapse( node, 0 );
		},
		[
			hasMultiSelection,
			isMultiSelecting,
			multiSelectedBlockClientIds,
			selectedBlockClientId,
			initialPosition,
			isFullSelection,
		]
	);
}
