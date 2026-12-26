import { __, isRTL } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { displayShortcut } from '@wordpress/keycodes';
import { undo as undoIcon, redo as redoIcon } from '@wordpress/icons';
import { forwardRef } from '@wordpress/element';
import type { ForwardedRef } from 'react';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

function EditorHistoryUndo(
	props: Record< string, unknown >,
	ref: ForwardedRef< HTMLButtonElement >
) {
	const hasUndo = useSelect( ( select ) => {
		const editor = unlock( select( editorStore ) );
		// A pending suggestion Undo would withdraw may not be in the
		// history at all (see `hasSuggestionUndo`).
		return editor.hasEditorUndo() || editor.hasSuggestionUndo();
	}, [] );
	const { undo } = useDispatch( editorStore );
	return (
		<WCButton
			__next40pxDefaultSize
			{ ...props }
			ref={ ref }
			icon={ ! isRTL() ? undoIcon : redoIcon }
			/* translators: button label text should, if possible, be under 16 characters. */
			label={ __( 'Undo' ) }
			shortcut={ displayShortcut.primary( 'z' ) }
			// If there are no undo levels we don't want to actually disable this
			// button, because it will remove focus for keyboard users.
			// See: https://github.com/WordPress/gutenberg/issues/3486
			aria-disabled={ ! hasUndo }
			onClick={ hasUndo ? undo : undefined }
			className="editor-history__undo"
		/>
	);
}

/**
 * Renders the undo button for the editor history.
 */
export default forwardRef( EditorHistoryUndo );
