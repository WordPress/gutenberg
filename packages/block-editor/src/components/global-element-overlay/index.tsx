import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface GlobalElementOverlayProps {
	/** The global element's block. */
	clientId: string;
	/** What the button says: "Edit header", for one. */
	label: string;
	/** Opens the element in its own editor. */
	onEdit: () => void;
	/**
	 * Names the element itself rather than the block showing it, such as
	 * `wp_template_part:theme//header`, so focus can come back to its button
	 * when the page is shown again, which gives every block a new client ID.
	 */
	returnKey: string;
}

/**
 * The element whose button last opened it, until focus is back on that button
 * or something else has it.
 */
let pendingReturnKey: string | undefined;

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
 * returns to the button once the page is shown again. Where the page shows the
 * same element more than once, focus returns to the first of them.
 *
 * @param props           Component props.
 * @param props.clientId  The global element's block.
 * @param props.label     What the button says.
 * @param props.onEdit    Opens the element in its own editor.
 * @param props.returnKey Names the element, for focus to come back to it.
 */
export default function GlobalElementOverlay( {
	clientId,
	label,
	onEdit,
	returnKey,
}: GlobalElementOverlayProps ) {
	// Zoomed out, the page is arranged by its sections, and a global element
	// is one of them like any other.
	const isZoomOut = useSelect(
		( select ) => unlock( select( blockEditorStore ) ).isZoomOut(),
		[]
	);
	const { selectBlock } = useDispatch( blockEditorStore );
	const buttonRef = useRef< HTMLButtonElement >( null );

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
		if ( isZoomOut || pendingReturnKey !== returnKey ) {
			return;
		}

		let elapsed = 0;
		const interval = setInterval( () => {
			elapsed += RETURN_INTERVAL;
			const button = buttonRef.current;
			if ( ! button || pendingReturnKey !== returnKey ) {
				clearInterval( interval );
				return;
			}
			const block = button.closest< HTMLElement >( '[data-block]' );
			const active = button.ownerDocument.activeElement;
			// The editor may restore focus to the element's block itself,
			// along with its selection, which is as good as lost here.
			if ( isFocusLost( button ) || ( block && active === block ) ) {
				pendingReturnKey = undefined;
				clearInterval( interval );
				button.focus();
			} else if ( elapsed >= RETURN_TIMEOUT ) {
				pendingReturnKey = undefined;
				clearInterval( interval );
			}
		}, RETURN_INTERVAL );

		return () => clearInterval( interval );
	}, [ isZoomOut, returnKey ] );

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
					selectBlock( clientId );
					pendingReturnKey = returnKey;
					onEdit();
				} }
			>
				{ label }
			</WCButton>
		</div>
	);
}
