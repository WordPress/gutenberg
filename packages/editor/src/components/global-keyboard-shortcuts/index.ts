import { speak } from '@wordpress/a11y';
import { __ } from '@wordpress/i18n';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { useDispatch, useSelect } from '@wordpress/data';
import { useViewportMatch } from '@wordpress/compose';
import { store as interfaceStore } from '@wordpress/interface';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { ALL_NOTES_SIDEBAR } from '../collab-sidebar/constants';
import { FULL_TIER, COMPACT_TIER } from '../visual-editor/canvas-margin';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const { usesNativeUndo } = unlock( blockEditorPrivateApis );

/**
 * Handles the keyboard shortcuts for the editor.
 *
 * It provides functionality for various keyboard shortcuts such as toggling editor mode,
 * toggling distraction-free mode, undo/redo, saving the post, toggling list view,
 * and toggling the sidebar.
 */
export default function EditorKeyboardShortcuts() {
	const isLargeViewport = useViewportMatch( 'medium' );
	const isModeToggleDisabled = useSelect( ( select ) => {
		const { richEditingEnabled, codeEditingEnabled } =
			select( editorStore ).getEditorSettings();
		return ! richEditingEnabled || ! codeEditingEnabled;
	}, [] );
	const { isZoomedOut, isDevicePreview, notesDisplayMode } = useSelect(
		( select ) => {
			return {
				isZoomedOut: unlock( select( blockEditorStore ) ).isZoomOut(),
				isDevicePreview:
					select( editorStore ).getDeviceType() !== 'Desktop',
				notesDisplayMode:
					select( preferencesStore ).get(
						'core',
						'notesDisplayMode'
					) ?? 'full',
			};
		},
		[]
	);
	const { getBlockSelectionStart } = useSelect( blockEditorStore );
	const { getActiveComplementaryArea } = useSelect( interfaceStore );
	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );
	const { set: setPreference } = useDispatch( preferencesStore );
	const {
		redo,
		undo,
		savePost,
		setIsListViewOpened,
		switchEditorMode,
		toggleDistractionFree,
	} = useDispatch( editorStore );
	const {
		isEditedPostDirty,
		isPostSavingLocked,
		isListViewOpened,
		getEditorMode,
		isSavingNonPostEntityChanges,
	} = useSelect( editorStore );

	useShortcut(
		'core/editor/toggle-mode',
		() => {
			switchEditorMode(
				getEditorMode() === 'visual' ? 'text' : 'visual'
			);
		},
		{
			isDisabled: isModeToggleDisabled,
		}
	);

	useShortcut( 'core/editor/toggle-distraction-free', () => {
		toggleDistractionFree();
	} );

	useShortcut( 'core/editor/undo', ( event ) => {
		if ( usesNativeUndo( event ) ) {
			return;
		}
		undo();
		event.preventDefault();
	} );

	useShortcut( 'core/editor/redo', ( event ) => {
		if ( usesNativeUndo( event ) ) {
			return;
		}
		redo();
		event.preventDefault();
	} );

	useShortcut( 'core/editor/save', ( event ) => {
		event.preventDefault();

		/**
		 * Do not save the post if post saving is locked.
		 */
		if ( isPostSavingLocked() || isSavingNonPostEntityChanges() ) {
			return;
		}

		// TODO: This should be handled in the `savePost` effect in
		// considering `isSaveable`. See note on `isEditedPostSaveable`
		// selector about dirtiness and meta-boxes.
		//
		// See: `isEditedPostSaveable`
		if ( ! isEditedPostDirty() ) {
			return;
		}

		savePost();
	} );

	// Only opens the list view. Other functionality for this shortcut happens in the rendered sidebar.
	useShortcut( 'core/editor/toggle-list-view', ( event ) => {
		if ( ! isListViewOpened() ) {
			event.preventDefault();
			setIsListViewOpened( true );
		}
	} );

	useShortcut( 'core/editor/toggle-sidebar', ( event ) => {
		// This shortcut has no known clashes, but use preventDefault to prevent any
		// obscure shortcuts from triggering.
		event.preventDefault();
		const isEditorSidebarOpened = [
			'edit-post/document',
			'edit-post/block',
		].includes( getActiveComplementaryArea( 'core' )! );

		if ( isEditorSidebarOpened ) {
			disableComplementaryArea( 'core' );
		} else {
			const sidebarToOpen = getBlockSelectionStart()
				? 'edit-post/block'
				: 'edit-post/document';
			enableComplementaryArea( 'core', sidebarToOpen );
		}
	} );

	useShortcut( 'core/editor/toggle-notes-panel', ( event ) => {
		event.preventDefault();
		const isNotesAreaOpen =
			getActiveComplementaryArea( 'core' ) === ALL_NOTES_SIDEBAR;

		// If the "All notes" sidebar is open, closing it hides notes.
		if ( isNotesAreaOpen ) {
			disableComplementaryArea( 'core' );
			setPreference( 'core', 'notesDisplayMode', 'hidden' );
			speak( __( 'Notes hidden.' ) );
			return;
		}

		// Calculate available canvas margin room.
		const canvasIframe = document.querySelector(
			'iframe[name="editor-canvas"]'
		);
		const canvasWidth =
			canvasIframe?.parentElement?.clientWidth ??
			canvasIframe?.clientWidth ??
			window.innerWidth;

		const canExpand =
			isLargeViewport &&
			! isZoomedOut &&
			! isDevicePreview &&
			canvasWidth >= FULL_TIER.minCanvasWidth;
		const canMinimize =
			isLargeViewport &&
			! isZoomedOut &&
			! isDevicePreview &&
			canvasWidth >= COMPACT_TIER.minCanvasWidth;

		// On small viewports or when there's no room for floating notes, open the All notes panel.
		if ( ! canMinimize ) {
			enableComplementaryArea( 'core', ALL_NOTES_SIDEBAR );
			return;
		}

		// If expand is not available, toggle between minimized and hidden.
		if ( ! canExpand ) {
			const effectiveMode =
				notesDisplayMode === 'full' ? 'minimized' : notesDisplayMode;
			const nextMode =
				effectiveMode === 'minimized' ? 'hidden' : 'minimized';
			setPreference( 'core', 'notesDisplayMode', nextMode );
			speak(
				nextMode === 'minimized'
					? __( 'Notes minimized.' )
					: __( 'Notes hidden.' )
			);
			return;
		}

		// Full cycle: hidden -> minimized -> full -> hidden.
		const nextModeMap = {
			hidden: 'minimized',
			minimized: 'full',
			full: 'hidden',
		} as const;
		const nextMode =
			nextModeMap[ notesDisplayMode as keyof typeof nextModeMap ] ??
			'minimized';
		const modeMessages = {
			full: __( 'Notes expanded.' ),
			minimized: __( 'Notes minimized.' ),
			hidden: __( 'Notes hidden.' ),
		};
		setPreference( 'core', 'notesDisplayMode', nextMode );
		speak( modeMessages[ nextMode ] );
	} );

	return null;
}
