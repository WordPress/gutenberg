import { Button as WCButton } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface GlobalElementOverlayProps {
	/** The global element's block. */
	clientId: string;
	/** What the button says: "Edit header", for one. */
	label: string;
	/** How to start editing, when the block has more to set up than the store. */
	onEdit?: () => void;
}

/**
 * Whether focus has nowhere to be: on the page's body, or on something that is
 * on its way out of it, like the bar that closed the element.
 *
 * @param element Any element in the canvas.
 * @return Whether moving focus here would take it from nothing.
 */
function isFocusLost( element: HTMLElement ) {
	const view = element.ownerDocument.defaultView;
	const frame = view?.frameElement as HTMLElement | null | undefined;
	const topDocument = frame?.ownerDocument ?? element.ownerDocument;
	const active = topDocument.activeElement;

	if ( ! active || active === topDocument.body ) {
		return true;
	}

	// Focus can only be in the canvas if the frame holds it, and then it is
	// lost if the canvas's own document has nothing focused.
	if ( frame && active === frame ) {
		const inner = element.ownerDocument.activeElement;
		return ! inner || inner === element.ownerDocument.body;
	}

	return !! active.closest( '.editor-section-isolation-bar' );
}

/**
 * What a global element shows when it is hovered or focused: a tint over the
 * whole element and a button that says what editing it means.
 *
 * A global element, such as a header, belongs to every page that uses it, not
 * to the one being edited. Offering it a block toolbar, as for the page's own
 * blocks, says the opposite. This says, before anything is clicked, that this
 * part of the page is different, and opens it from one place.
 *
 * Focus stays with the journey. Pressing the button takes focus to Done, in
 * the bar above the element once it opens, and Done brings it back here. The
 * button stays rendered, though hidden, until Done has taken focus, so there
 * is no moment where focus has nowhere to be.
 *
 * @param props          Component props.
 * @param props.clientId The global element's block.
 * @param props.label    What the button says: "Edit header", for one.
 * @param props.onEdit   How to start editing, if not through the store.
 */
export default function GlobalElementOverlay( {
	clientId,
	label,
	onEdit,
}: GlobalElementOverlayProps ) {
	const { isAvailable, isJourneySubject, isIdle, isReceding } = useSelect(
		( select ) => {
			const {
				isSectionBlock,
				isSyncedBlock,
				isZoomOut,
				getSectionIsolationPhase,
				getSectionIsolationSubject,
			} = unlock( select( blockEditorStore ) );
			const phase = getSectionIsolationPhase();
			const isSubject = getSectionIsolationSubject() === clientId;
			return {
				isAvailable:
					isSectionBlock( clientId ) &&
					isSyncedBlock( clientId ) &&
					! isZoomOut(),
				isJourneySubject: isSubject,
				isIdle: phase === 'idle',
				// Kept rendered while the element sets off, so the button
				// still holds focus until Done is there to take it.
				isReceding: isSubject && phase === 'recede',
			};
		},
		[ clientId ]
	);

	const blockEditorDispatch = useDispatch( blockEditorStore );

	const buttonRef = useRef< HTMLButtonElement >( null );

	/*
	 * Coming home: this element was the one edited, and the bar that closed it
	 * has gone, taking focus with it. Focus comes back to the button that led
	 * in, which is where the user left from.
	 */
	const wasSubjectRef = useRef( false );
	useEffect( () => {
		if ( isJourneySubject ) {
			wasSubjectRef.current = true;
			return;
		}
		if ( ! isIdle || ! wasSubjectRef.current ) {
			return;
		}
		wasSubjectRef.current = false;
		const button = buttonRef.current;
		if ( button && isFocusLost( button ) ) {
			button.focus();
		}
	}, [ isJourneySubject, isIdle ] );

	if ( ! isAvailable && ! isReceding ) {
		return null;
	}

	return (
		<div
			className="block-editor-global-element-overlay"
			data-receding={ isReceding || undefined }
		>
			<WCButton
				ref={ buttonRef }
				className="block-editor-global-element-overlay__button"
				variant="primary"
				size="compact"
				onClick={ ( event: React.MouseEvent ) => {
					// The click is for the button, not for selecting the block
					// it sits on.
					event.stopPropagation();
					if ( onEdit ) {
						onEdit();
					} else {
						unlock( blockEditorDispatch ).editContentOnlySection(
							clientId
						);
					}
				} }
			>
				{ label }
			</WCButton>
		</div>
	);
}
