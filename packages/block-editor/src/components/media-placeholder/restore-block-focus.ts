import {
	useCallback,
	useContext,
	useLayoutEffect,
	useRef,
} from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { useBlockEditContext } from '../block-edit/context';
import { useBlockElementRef } from '../block-list/use-block-props/use-block-refs';
import { BlockRefs } from '../provider/block-refs-provider';
import { store as blockEditorStore } from '../../store';

/**
 * Moves focus to the selected block when the focused element is removed
 * together with this component. Render it before the focusable elements.
 */
export function RestoreBlockFocus() {
	// Outside a block there is no client ID, and no element is found for it.
	const clientId = useBlockEditContext().clientId as string;
	const { refsMap } = useContext( BlockRefs );
	const { isBlockSelected } = useSelect( blockEditorStore );
	const documentRef = useRef< Document >( undefined );

	useBlockElementRef(
		clientId,
		useCallback( ( element: Element | null | undefined ) => {
			// Keep the document, as the element may be gone on unmount.
			if ( element ) {
				documentRef.current = element.ownerDocument;
			}
		}, [] )
	);

	useLayoutEffect(
		() => () => {
			const ownerDocument = documentRef.current;
			const previousElement = ownerDocument?.activeElement;

			// Wait for the block to render its new content.
			window.queueMicrotask( () => {
				if (
					previousElement &&
					! previousElement.isConnected &&
					ownerDocument.activeElement === ownerDocument.body &&
					isBlockSelected( clientId )
				) {
					( refsMap.get( clientId ) as HTMLElement )?.focus();
				}
			} );
		},
		[ clientId, refsMap, isBlockSelected ]
	);

	return null;
}
