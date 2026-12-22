import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { useBlockEditContext } from '../block-edit';

interface GlobalElementOverlayProps {
	/** What the button says: "Edit header", for one. */
	label: string;
	/** Opens the element in its own editor. */
	onEdit: () => void;
}

/**
 * Whether one of these buttons opened something, until focus is back on the
 * button of the block the editor selects again on the way back, or something
 * else has it. The editor restores that selection itself, so where a page
 * shows the same element twice, focus returns to the one that was opened.
 */
let isReturnPending = false;

// How long focus is waited for after the element comes back on screen. Long
// enough for the way back out to finish animating away, short enough that a
// late arrival doesn't take focus from where the user has moved it since.
const RETURN_TIMEOUT = 2000;
const RETURN_INTERVAL = 50;

/**
 * Whether focus has nowhere to be: on a document's body, or on the canvas's
 * frame with nothing in it focused.
 *
 * @param element Any element in the canvas.
 * @return Whether moving focus here would take it from nothing.
 */
function isFocusLost( element: HTMLElement ) {
	const frame = element.ownerDocument.defaultView?.frameElement;
	const topDocument = frame?.ownerDocument ?? element.ownerDocument;
	const active = topDocument.activeElement;

	if ( ! active || active === topDocument.body ) {
		return true;
	}

	if ( frame && active === frame ) {
		const inner = element.ownerDocument.activeElement;
		return ! inner || inner === element.ownerDocument.body;
	}

	return false;
}

/**
 * What a global element, such as a header, shows when it is hovered, focused
 * or selected: a tint over the whole element and one button that names it and
 * opens it in its own editor.
 *
 * A global element belongs to every page that uses it, not to the one being
 * edited. A block toolbar on it would say the opposite: that it is one of the
 * page's own blocks, to be changed here.
 *
 * Focus follows the user there and back. Pressing the button selects the
 * element, so the editor can restore that selection on the way back, and focus
 * returns to the button of the block it selects once the page is shown again.
 *
 * @param props        Component props.
 * @param props.label  What the button says.
 * @param props.onEdit Opens the element in its own editor.
 */
export default function GlobalElementOverlay( {
	label,
	onEdit,
}: GlobalElementOverlayProps ) {
	const { clientId, isSelected } = useBlockEditContext();
	// Zoomed out, the page is arranged by its sections, and a global element
	// is one of them like any other.
	const isZoomOut = useSelect(
		( select ) => unlock( select( blockEditorStore ) ).isZoomOut(),
		[]
	);
	const { selectBlock } = useDispatch( blockEditorStore );
	const buttonRef = useRef< HTMLButtonElement >( null );
	// Only a button shown after one was pressed is a way back to it: the one
	// pressed is selected as it is pressed, but has its focus already.
	const isShownOnReturn = useRef( isReturnPending ).current;

	/*
	 * Until it is selected, a block whose inner blocks are controlled, such as
	 * a synced pattern, makes its contents inert, so a first click selects it
	 * rather than something in it (see `useDisabled` in `useBlockProps`). The
	 * overlay isn't its contents but the way into them, and has to work from
	 * the first click and be focusable when focus comes back to it.
	 */
	const overlayRef = useRefEffect< HTMLDivElement >( ( node ) => {
		const release = () => {
			if ( node.hasAttribute( 'inert' ) ) {
				node.removeAttribute( 'inert' );
			}
		};
		release();
		const observer = new node.ownerDocument.defaultView!.MutationObserver(
			release
		);
		observer.observe( node, { attributeFilter: [ 'inert' ] } );
		return () => observer.disconnect();
	}, [] );

	useEffect( () => {
		if (
			isZoomOut ||
			! isShownOnReturn ||
			! isSelected ||
			! isReturnPending
		) {
			return;
		}

		let elapsed = 0;
		const interval = setInterval( () => {
			elapsed += RETURN_INTERVAL;
			const button = buttonRef.current;
			if ( ! button || ! isReturnPending ) {
				clearInterval( interval );
				return;
			}
			const block = button.closest< HTMLElement >( '[data-block]' );
			const active = button.ownerDocument.activeElement;
			// The editor may restore focus to the element's block itself,
			// along with its selection, which is as good as lost here.
			if ( isFocusLost( button ) || ( block && active === block ) ) {
				isReturnPending = false;
				clearInterval( interval );
				button.focus();
			} else if ( elapsed >= RETURN_TIMEOUT ) {
				isReturnPending = false;
				clearInterval( interval );
			}
		}, RETURN_INTERVAL );

		return () => clearInterval( interval );
	}, [ isZoomOut, isShownOnReturn, isSelected ] );

	if ( isZoomOut ) {
		return null;
	}

	return (
		<div ref={ overlayRef } className="block-editor-global-element-overlay">
			<WCButton
				ref={ buttonRef }
				className="block-editor-global-element-overlay__button"
				variant="primary"
				size="compact"
				onClick={ ( event: React.MouseEvent ) => {
					// The click is for the button, not for the block it sits
					// on, which is selected here instead: the editor keeps the
					// selection to restore when the user comes back.
					event.stopPropagation();
					if ( clientId ) {
						selectBlock( clientId );
					}
					isReturnPending = true;
					onEdit();
				} }
			>
				{ label }
			</WCButton>
		</div>
	);
}
