import { __ } from '@wordpress/i18n';
import { useDispatch } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import clsx from 'clsx';
import { Button as WCButton } from '@wordpress/components';
import { Text } from '@wordpress/ui';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { Icon, symbol, symbolFilled } from '@wordpress/icons';
import { unlock } from '../../lock-unlock';
import useEditedSectionDetails from '../document-bar/useEditedSectionDetails';

interface EditedSection {
	patternTitle: string;
	type: 'pattern' | 'synced-pattern' | 'template-part';
	postType?: string;
	postId?: string | number;
	area?: string;
}

/**
 * Says, in words, what editing this element changes beyond the page.
 *
 * @param section The edited section's details.
 * @return The message, or nothing for a local element.
 */
function getScopeMessage( section: EditedSection ) {
	if ( section.type === 'template-part' ) {
		if ( section.area === 'header' ) {
			return __( 'Changes appear on every page that uses this header.' );
		}
		if ( section.area === 'footer' ) {
			return __( 'Changes appear on every page that uses this footer.' );
		}
		return __( 'Changes appear everywhere this template part is used.' );
	}
	if ( section.type === 'synced-pattern' ) {
		return __( 'Changes appear everywhere this pattern is used.' );
	}
	return undefined;
}

/**
 * Whether focus has nowhere to be, or is still where the user opened the
 * element from, in the canvas.
 *
 * @param doc The editor's document.
 * @return Whether Done may take focus.
 */
function mayTakeFocus( doc: Document ) {
	const active = doc.activeElement;
	return (
		! active ||
		active === doc.body ||
		active.tagName === 'IFRAME' ||
		!! active.closest( '.editor-visual-editor' )
	);
}

/**
 * The bar above an element that is being edited in place, away from the page
 * around it. It names the element, says how far its changes reach, and has
 * the one way back to the page: Done, which keeps the changes, to be saved
 * with the page's own through the editor's Save.
 *
 * The element is opened from a button laid over it, and focus moves from that
 * button to Done, so it always has somewhere to be. Done takes it back.
 *
 * @param props           Component props.
 * @param props.isLeaving Whether the element has just been left, and the bar
 *                        is fading out with the rest of the isolation.
 */
export default function SectionIsolationBar( {
	isLeaving = false,
}: {
	isLeaving?: boolean;
} ) {
	// The hook is untyped JavaScript, documented as returning an object.
	const section = useEditedSectionDetails() as EditedSection | null;

	const blockEditorDispatch = useDispatch( blockEditorStore );

	const doneRef = useRef< HTMLButtonElement >( null );
	useEffect( () => {
		const done = doneRef.current;
		if ( done && mayTakeFocus( done.ownerDocument ) ) {
			done.focus();
		}
	}, [] );

	/*
	 * Leaving, the store no longer has an element being edited, but the bar
	 * still has to show what it showed while it fades out, rather than
	 * blanking on the way.
	 */
	const [ lastShown, setLastShown ] = useState< EditedSection | undefined >(
		undefined
	);
	if ( section && ! isLeaving && lastShown !== section ) {
		setLastShown( section );
	}
	const shown = isLeaving || ! section ? lastShown : section;

	const message = shown ? getScopeMessage( shown ) : undefined;
	const title = shown?.patternTitle ?? '';

	if ( ! shown ) {
		return null;
	}

	return (
		<div
			className={ clsx( 'editor-section-isolation-bar', {
				'is-leaving': isLeaving,
			} ) }
			role="region"
			aria-label={ __( 'Editing in place' ) }
		>
			<div className="editor-section-isolation-bar__label">
				{ message && (
					<Icon
						className="editor-section-isolation-bar__icon"
						icon={
							shown.type === 'template-part'
								? symbolFilled
								: symbol
						}
					/>
				) }
				<Text
					variant="heading-md"
					className="editor-section-isolation-bar__title"
				>
					{ title }
				</Text>
				{ message && (
					<Text
						variant="body-md"
						className="editor-section-isolation-bar__message"
					>
						{ message }
					</Text>
				) }
			</div>
			<div className="editor-section-isolation-bar__actions">
				<WCButton
					ref={ doneRef }
					size="compact"
					variant="secondary"
					onClick={ () =>
						unlock(
							blockEditorDispatch
						).stopEditingContentOnlySection()
					}
				>
					{ __( 'Done' ) }
				</WCButton>
			</div>
		</div>
	);
}
