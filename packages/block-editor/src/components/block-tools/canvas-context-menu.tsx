import type { MouseEvent } from 'react';
import { useRef, useState } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { isFormElement } from '@wordpress/dom';
import { BlockSettingsDropdown } from '../block-settings-menu/block-settings-dropdown';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * The right-click a menu is open for.
 */
type CanvasContextMenuState = {
	/** Tells one right-click's menu from the next. */
	id: number;
	/** Whether the menu is open. */
	isOpen: boolean;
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
	const {
		canEditBlock,
		getBlockEditingMode,
		getSelectedBlockClientIds,
		getSelectionStart,
		getSelectionEnd,
		getSettings,
		isZoomOut,
	} = unlock( useSelect( blockEditorStore ) );
	const { selectBlock } = useDispatch( blockEditorStore );

	// The selection when the secondary button went down. The click itself
	// moves the caret and selects the clicked block, so by the time the menu
	// is asked for, the store may already describe the click instead.
	const selectionRef = useRef< {
		editedClientIds: string[];
		selectedClientIds: string[];
	} | null >( null );

	const getSelection = () => {
		// The blocks holding the caret or a text selection. A text selection
		// across blocks covers the blocks between its ends as well.
		const ends = [ getSelectionStart(), getSelectionEnd() ]
			.filter( ( end ) => end.attributeKey !== undefined )
			.map( ( end ) => end.clientId );
		const clientIds = getSelectedBlockClientIds();
		return {
			editedClientIds: ends.length
				? [ ...new Set( [ ...ends, ...clientIds ] ) ]
				: [],
			// The blocks selected as blocks.
			selectedClientIds: ends.length ? [] : clientIds,
		};
	};

	// What a right-click means, for the two handlers that have to agree on it.
	//
	// 1. On text being edited or a form field, the browser's menu keeps
	//    cut, copy, paste and spelling.
	// 2. On media in a selected block, it keeps saving and opening the file.
	// 3. On a link in a block that is not selected, it keeps opening and
	//    copying the address.
	// 4. Anywhere else, the block's Options menu opens.
	const resolve = ( event: MouseEvent ) => {
		if ( ! getSettings().allowRightClickOverrides || isZoomOut() ) {
			return undefined;
		}

		const target = event.target as Element;

		// A form field keeps the browser's menu even in a selected block,
		// as typing in it leaves the block selected as a block.
		if ( isFormElement( target ) ) {
			return undefined;
		}

		const { editedClientIds, selectedClientIds } =
			selectionRef.current ?? getSelection();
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

		// Within a text selection across blocks, the blocks nested in those
		// it covers are covered too. With only a caret, just its own block
		// is, so a block nested in it still opens its own menu.
		const editedAncestor = getSelectedAncestor( target, editedClientIds );
		const isEdited =
			editedAncestor !== undefined &&
			( editedAncestor === clientId || editedClientIds.length > 1 );

		// Media keeps saving and opening the file once its block is selected,
		// whether as a block or as the text an inline image sits in.
		if ( isMedia( target ) ) {
			return selectedAncestor || isEdited
				? undefined
				: { clientIds: [ clientId ], isWithinSelection: false };
		}

		// A click within the selected blocks acts on all of them, as it
		// does in the List View.
		if ( selectedAncestor ) {
			return {
				clientIds: selectedClientIds,
				isWithinSelection: true,
			};
		}

		if ( isEdited || target.closest( 'a[href]' ) ) {
			return undefined;
		}

		return { clientIds: [ clientId ], isWithinSelection: false };
	};

	const onMouseDown = ( event: MouseEvent ) => {
		selectionRef.current = event.button === 2 ? getSelection() : null;

		// The secondary button places the caret too, which would collapse
		// a selection of blocks to the clicked one while its own menu is
		// opening. Preventing that default keeps the selection the menu
		// was aimed at, as the List View does for the same reason. The
		// default is left alone everywhere else, so an ordinary
		// right-click still places the caret for the browser's own menu.
		if ( event.button === 2 && resolve( event )?.isWithinSelection ) {
			event.preventDefault();
		}
	};

	const onContextMenu = ( event: MouseEvent ) => {
		if ( event.defaultPrevented ) {
			return;
		}

		const target = event.target as Element;
		const resolved = resolve( event );
		selectionRef.current = null;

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
			id: event.timeStamp,
			isOpen: true,
			clientIds,
			anchor: getCursorAnchor( event, target ),
		} );
	};

	// The menu closes itself a moment after the focus leaves it, by which
	// time a second right-click may have opened another. Only the menu that
	// is still open is closed. It stays mounted, as it renders the dialogs its
	// items open.
	const closeMenu = ( closing: CanvasContextMenuState ) =>
		setMenu( ( current ) =>
			current === closing ? { ...current, isOpen: false } : current
		);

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
	onClose: ( menu: CanvasContextMenuState ) => void;
} ) {
	return (
		<BlockSettingsDropdown
			clientIds={ menu.clientIds }
			open={ menu.isOpen }
			onToggle={ ( isOpen: boolean ) => {
				if ( ! isOpen ) {
					onClose( menu );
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
