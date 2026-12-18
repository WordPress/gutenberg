import { speak } from '@wordpress/a11y';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCommandLoader } from '@wordpress/commands';
import type { CommandConfig, CommandLoaderHook } from '@wordpress/commands';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useViewportMatch } from '@wordpress/compose';
import { store as interfaceStore } from '@wordpress/interface';
import { store as preferencesStore } from '@wordpress/preferences';
import { comment as commentIcon } from '@wordpress/icons';
import { ALL_NOTES_SIDEBAR } from './constants';
import { store as editorStore } from '../../store';
import { useNoteThreads } from './hooks';
import {
	focusAllNotesSidebar,
	getDisplayModeMessage,
	getEffectiveDisplayMode,
	getNotesDisplayCapabilities,
	restoreFocusAfterNotesChange,
	useCanvasMarginRoom,
} from './utils/display-mode';
import { unlock } from '../../lock-unlock';

/**
 * Hook consumed by `useCommandLoader`. Returns commands to control notes
 * display modes (expand, minimize, hide) and the All Notes panel.
 */
const useCollabSidebarCommandsLoader: CommandLoaderHook = () => {
	const isLargeViewport = useViewportMatch( 'medium' );
	const room = useCanvasMarginRoom();

	const {
		postId,
		selectedBlockClientId,
		isNotesAreaOpen,
		notesDisplayMode,
		isZoomedOut,
		isDevicePreview,
	} = useSelect( ( select ) => {
		const { getCurrentPostId } = unlock( select( editorStore ) );
		return {
			postId: getCurrentPostId(),
			selectedBlockClientId:
				select( blockEditorStore ).getSelectedBlockClientIds()[ 0 ],
			isNotesAreaOpen:
				select( interfaceStore ).getActiveComplementaryArea(
					'core'
				) === ALL_NOTES_SIDEBAR,
			notesDisplayMode: select( preferencesStore ).get(
				'core',
				'notesDisplayMode'
			),
			isZoomedOut: unlock( select( blockEditorStore ) ).isZoomOut(),
			isDevicePreview:
				select( editorStore ).getDeviceType() !== 'Desktop',
		};
	}, [] );

	const { notes } = useNoteThreads( typeof postId === 'number' ? postId : 0 );

	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );
	const { set: setPreference } = useDispatch( preferencesStore );

	// On large viewports with no notes the sidebar isn't rendered, so calling enableComplementaryArea for it would produce no visible result.
	const showAllNotesSidebar =
		notes.length > 0 || ! isLargeViewport || isNotesAreaOpen;

	const { canExpand, canMinimize } = getNotesDisplayCapabilities( {
		isLargeViewport,
		isZoomedOut,
		isDevicePreview,
		room,
	} );
	const effectiveMode = getEffectiveDisplayMode(
		notesDisplayMode,
		canExpand
	);

	const commands = useMemo( () => {
		const result: CommandConfig[] = [];

		if ( canExpand && ( effectiveMode !== 'full' || isNotesAreaOpen ) ) {
			result.push( {
				name: 'core/expand-notes',
				label: __( 'Expand notes' ),
				searchLabel: __( 'expand notes show annotations comments' ),
				icon: commentIcon,
				category: 'command',
				callback: ( { close } ) => {
					setPreference( 'core', 'notesDisplayMode', 'full' );
					if ( isNotesAreaOpen ) {
						disableComplementaryArea( 'core' );
					}
					speak( getDisplayModeMessage( 'full' ) );
					close();
					restoreFocusAfterNotesChange( {
						selectedBlockClientId,
						closedAllNotes: isNotesAreaOpen,
					} );
				},
			} );
		}

		if (
			canMinimize &&
			( effectiveMode !== 'minimized' || isNotesAreaOpen )
		) {
			result.push( {
				name: 'core/minimize-notes',
				label: __( 'Minimize notes' ),
				searchLabel: __( 'minimize notes annotations comments' ),
				icon: commentIcon,
				category: 'command',
				callback: ( { close } ) => {
					setPreference( 'core', 'notesDisplayMode', 'minimized' );
					if ( isNotesAreaOpen ) {
						disableComplementaryArea( 'core' );
					}
					speak( getDisplayModeMessage( 'minimized' ) );
					close();
					restoreFocusAfterNotesChange( {
						selectedBlockClientId,
						closedAllNotes: isNotesAreaOpen,
					} );
				},
			} );
		}

		if (
			canMinimize &&
			( effectiveMode !== 'hidden' || isNotesAreaOpen )
		) {
			result.push( {
				name: 'core/hide-notes',
				label: __( 'Hide notes' ),
				searchLabel: __( 'hide notes annotations comments' ),
				icon: commentIcon,
				category: 'command',
				callback: ( { close } ) => {
					setPreference( 'core', 'notesDisplayMode', 'hidden' );
					if ( isNotesAreaOpen ) {
						disableComplementaryArea( 'core' );
					}
					speak( getDisplayModeMessage( 'hidden' ) );
					close();
					restoreFocusAfterNotesChange( {
						selectedBlockClientId,
						closedAllNotes: isNotesAreaOpen,
						hidFloatingNotes: true,
					} );
				},
			} );
		}

		if ( showAllNotesSidebar ) {
			result.push( {
				name: 'core/toggle-notes-panel',
				label: isNotesAreaOpen
					? __( 'Hide all notes' )
					: __( 'Show all notes' ),
				searchLabel: __(
					'show hide all notes panel annotations comments'
				),
				icon: commentIcon,
				category: 'command',
				callback: ( { close } ) => {
					if ( isNotesAreaOpen ) {
						disableComplementaryArea( 'core' );
						speak( __( 'All notes panel closed.' ) );
						close();
						restoreFocusAfterNotesChange( {
							selectedBlockClientId,
							closedAllNotes: true,
						} );
					} else {
						enableComplementaryArea( 'core', ALL_NOTES_SIDEBAR );
						speak( __( 'All notes panel opened.' ) );
						close();
						focusAllNotesSidebar();
					}
				},
			} );
		}

		return result;
	}, [
		canExpand,
		canMinimize,
		effectiveMode,
		isNotesAreaOpen,
		selectedBlockClientId,
		showAllNotesSidebar,
		setPreference,
		disableComplementaryArea,
		enableComplementaryArea,
	] );

	return {
		commands,
		isLoading: false,
	};
};

/**
 * Registers Notes related commands in the editor command palette.
 */
export function useCollabSidebarCommands() {
	useCommandLoader( {
		name: 'core/editor/collab-sidebar-commands',
		hook: useCollabSidebarCommandsLoader,
		context: 'block-editor',
	} );
}
