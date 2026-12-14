import type { MouseEvent } from 'react';
import { useCallback, useRef, useState } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { isFormElement } from '@wordpress/dom';
import { BlockSettingsDropdown } from '../block-settings-menu/block-settings-dropdown';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * The right-click a menu is open for.
 */
type CanvasContextMenuState = {
	/** The blocks the menu acts on. */
	clientIds: string[];
	/** Places the menu at the cursor. */
	anchor: { getBoundingClientRect: () => DOMRect };
};

/**
 * Gives the cursor position in the coordinate space of the document the menu
 * renders in. A click in the iframed canvas reports coordinates relative to
 * the iframe, so the frame's own position is added, as `bubbleEvent` does for
 * the events it forwards out of the iframe.
 *
 * @param event  The right-click.
 * @param target The element that was right-clicked.
 */
function getCursorAnchor( event: MouseEvent, target: Element ) {
	const frame = target.ownerDocument.defaultView?.frameElement;
	const { left, top } = frame
		? frame.getBoundingClientRect()
		: { left: 0, top: 0 };
	const x = event.clientX + left;
	const y = event.clientY + top;

	return {
		getBoundingClientRect: () => new window.DOMRect( x, y, 0, 0 ),
	};
}

/**
 * Whether the browser's own menu is the useful one for a right-clicked media
 * element, which it gives saving, copying and opening the file.
 *
 * The constructors come from the element's own window, as the canvas is
 * usually an iframe with its own globals.
 *
 * @param target The element that was right-clicked.
 */
function isMedia( target: Element ) {
	const view = target.ownerDocument.defaultView;
	return (
		!! view &&
		( target instanceof view.HTMLImageElement ||
			target instanceof view.HTMLMediaElement )
	);
}

/**
 * Finds the innermost block around an element that is selected as a block.
 *
 * @param target            The element that was right-clicked.
 * @param selectedClientIds The blocks selected as blocks.
 */
function getSelectedAncestor( target: Element, selectedClientIds: string[] ) {
	if ( ! selectedClientIds.length ) {
		return undefined;
	}

	const selected = new Set( selectedClientIds );
	let block = target.closest< HTMLElement >( '[data-block]' );
	while ( block ) {
		if ( selected.has( block.dataset.block! ) ) {
			return block.dataset.block;
		}
		block =
			block.parentElement?.closest< HTMLElement >( '[data-block]' ) ??
			null;
	}
	return undefined;
}

/**
 * Opens the block Options menu where a block in the canvas is right-clicked,
 * as right-clicking a List View row does.
 */
export function useCanvasContextMenu() {
	const [ menu, setMenu ] = useState< CanvasContextMenuState | null >( null );
	const { allowRightClickOverrides, isZoomOut } = useSelect( ( select ) => {
		const { getSettings, isZoomOut: _isZoomOut } = unlock(
			select( blockEditorStore )
		);
		return {
			allowRightClickOverrides: !! getSettings().allowRightClickOverrides,
			isZoomOut: _isZoomOut(),
		};
	}, [] );
	const {
		canEditBlock,
		getBlockEditingMode,
		getSelectedBlockClientIds,
		getSelectionStart,
		getSelectionEnd,
	} = unlock( useSelect( blockEditorStore ) );
	const { selectBlock } = useDispatch( blockEditorStore );

	// The blocks holding the caret or a text selection when the secondary
	// button went down. The click itself moves the caret, so by the time the
	// menu is asked for, the store may already describe the click instead.
	const editedClientIdsRef = useRef< string[] | null >( null );

	const getEditedClientIds = useCallback(
		() =>
			[ getSelectionStart(), getSelectionEnd() ]
				.filter( ( end ) => end.attributeKey !== undefined )
				.map( ( end ) => end.clientId ),
		[ getSelectionEnd, getSelectionStart ]
	);

	// What a right-click means, for the two handlers that have to agree on it.
	//
	// 1. On text being edited, the browser's menu keeps cut, copy, paste and
	//    spelling.
	// 2. On media or a link in a block that is not selected, it keeps saving,
	//    opening and copying the file or address.
	// 3. Anywhere else, the block's Options menu opens.
	const resolve = useCallback(
		( event: MouseEvent ) => {
			if ( ! allowRightClickOverrides || isZoomOut ) {
				return undefined;
			}

			const target = event.target as Element;

			// Blocks selected as blocks, rather than holding a caret or a text
			// selection.
			const isBlockSelection =
				getSelectionStart().attributeKey === undefined &&
				getSelectionEnd().attributeKey === undefined;
			const selectedClientIds = isBlockSelection
				? getSelectedBlockClientIds()
				: [];
			const selectedAncestor = getSelectedAncestor(
				target,
				selectedClientIds
			);
			const clientId =
				selectedAncestor ??
				target.closest< HTMLElement >( '[data-block]' )?.dataset.block;

			if (
				! clientId ||
				! canEditBlock( clientId ) ||
				getBlockEditingMode( clientId ) !== 'default'
			) {
				return undefined;
			}

			// A click within the selected blocks acts on all of them, as it
			// does in the List View, media included.
			if ( selectedAncestor ) {
				return {
					clientIds: selectedClientIds,
					isWithinSelection: true,
				};
			}

			const editedClientIds =
				editedClientIdsRef.current ?? getEditedClientIds();
			if (
				editedClientIds.includes( clientId ) ||
				isFormElement( target ) ||
				isMedia( target ) ||
				target.closest( 'a[href]' )
			) {
				return undefined;
			}

			return { clientIds: [ clientId ], isWithinSelection: false };
		},
		[
			allowRightClickOverrides,
			canEditBlock,
			getBlockEditingMode,
			getEditedClientIds,
			getSelectedBlockClientIds,
			getSelectionEnd,
			getSelectionStart,
			isZoomOut,
		]
	);

	const onMouseDown = useCallback(
		( event: MouseEvent ) => {
			editedClientIdsRef.current =
				event.button === 2 ? getEditedClientIds() : null;

			// The secondary button places the caret too, which would collapse
			// a selection of blocks to the clicked one while its own menu is
			// opening. Preventing that default keeps the selection the menu
			// was aimed at, as the List View does for the same reason. The
			// default is left alone everywhere else, so an ordinary
			// right-click still places the caret for the browser's own menu.
			if ( event.button === 2 && resolve( event )?.isWithinSelection ) {
				event.preventDefault();
			}
		},
		[ getEditedClientIds, resolve ]
	);

	const onContextMenu = useCallback(
		( event: MouseEvent ) => {
			if ( event.defaultPrevented ) {
				return;
			}

			const target = event.target as Element;
			const resolved = resolve( event );
			editedClientIdsRef.current = null;

			if ( ! resolved ) {
				return;
			}

			const { clientIds, isWithinSelection } = resolved;

			if ( ! isWithinSelection ) {
				// Without an initial position the block is selected but not
				// focused, leaving the focus for the menu that is about to
				// open, as the List View does.
				selectBlock( clientIds[ 0 ], null );
			}

			event.preventDefault();
			setMenu( {
				clientIds,
				anchor: getCursorAnchor( event, target ),
			} );
		},
		[ resolve, selectBlock ]
	);

	const closeMenu = useCallback( () => setMenu( null ), [] );

	return { onContextMenu, onMouseDown, menu, closeMenu };
}

/**
 * A `DropdownMenu` opens from a toggle button, while this menu opens from the
 * right-click and is anchored to the cursor, so the toggle renders nothing.
 */
function NoToggle() {
	return null;
}

/**
 * Renders the block Options menu at the cursor.
 *
 * @param props
 * @param props.menu    The right-click the menu is open for.
 * @param props.onClose Closes the menu.
 */
export function CanvasContextMenu( {
	menu,
	onClose,
}: {
	menu: CanvasContextMenuState;
	onClose: () => void;
} ) {
	return (
		<BlockSettingsDropdown
			clientIds={ menu.clientIds }
			open
			onToggle={ ( isOpen: boolean ) => {
				if ( ! isOpen ) {
					onClose();
				}
			} }
			popoverProps={ {
				anchor: menu.anchor,
				className: 'block-editor-block-settings-menu__popover',
				placement: 'bottom-start',
			} }
			toggleProps={ { as: NoToggle } }
		/>
	);
}
