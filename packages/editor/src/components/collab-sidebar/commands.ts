import { speak } from '@wordpress/a11y';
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
import { unlock } from '../../lock-unlock';

const getCollabSidebarCommandsLoader = (): CommandLoaderHook =>
	/**
	 * Inner hook consumed by useCommandLoader. Returns commands to control
	 * notes display modes (expand, minimize, hide) and the All Notes panel.
	 *
	 * @return An object containing available commands and loading state.
	 */
	function useCollabSidebarCommandsLoader() {
		const isLargeViewport = useViewportMatch( 'medium' );

		const { postId, isNotesAreaOpen, notesDisplayMode } = useSelect(
			( select ) => {
				const { getCurrentPostId } = unlock( select( editorStore ) );
				return {
					postId: getCurrentPostId(),
					isNotesAreaOpen:
						select( interfaceStore ).getActiveComplementaryArea(
							'core'
						) === ALL_NOTES_SIDEBAR,
					notesDisplayMode:
						select( preferencesStore ).get(
							'core',
							'notesDisplayMode'
						) ?? 'full',
				};
			},
			[]
		);

		const { notes } = useNoteThreads(
			typeof postId === 'number' ? postId : 0
		);

		const { enableComplementaryArea, disableComplementaryArea } =
			useDispatch( interfaceStore );
		const { set: setPreference } = useDispatch( preferencesStore );

		// On large viewports with no notes the sidebar isn't rendered, so calling
		// enableComplementaryArea for it would produce no visible result.
		const showAllNotesSidebar =
			notes.length > 0 || ! isLargeViewport || isNotesAreaOpen;

		const commands = useMemo( () => {
			const result: CommandConfig[] = [];

			if ( isLargeViewport ) {
				if ( notesDisplayMode !== 'full' ) {
					result.push( {
						name: 'core/expand-notes',
						label: __( 'Expand notes' ),
						searchLabel: __(
							'expand notes show annotations comments'
						),
						icon: commentIcon,
						category: 'command',
						callback: ( { close } ) => {
							setPreference( 'core', 'notesDisplayMode', 'full' );
							if ( isNotesAreaOpen ) {
								disableComplementaryArea( 'core' );
							}
							speak( __( 'Notes expanded.' ) );
							close();
						},
					} );
				}

				if ( notesDisplayMode !== 'minimized' ) {
					result.push( {
						name: 'core/minimize-notes',
						label: __( 'Minimize notes' ),
						searchLabel: __(
							'minimize notes annotations comments'
						),
						icon: commentIcon,
						category: 'command',
						callback: ( { close } ) => {
							setPreference(
								'core',
								'notesDisplayMode',
								'minimized'
							);
							if ( isNotesAreaOpen ) {
								disableComplementaryArea( 'core' );
							}
							speak( __( 'Notes minimized.' ) );
							close();
						},
					} );
				}

				if ( notesDisplayMode !== 'hidden' ) {
					result.push( {
						name: 'core/hide-notes',
						label: __( 'Hide notes' ),
						searchLabel: __( 'hide notes annotations comments' ),
						icon: commentIcon,
						category: 'command',
						callback: ( { close } ) => {
							setPreference(
								'core',
								'notesDisplayMode',
								'hidden'
							);
							if ( isNotesAreaOpen ) {
								disableComplementaryArea( 'core' );
							}
							speak( __( 'Notes hidden.' ) );
							close();
						},
					} );
				}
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
						} else {
							enableComplementaryArea(
								'core',
								ALL_NOTES_SIDEBAR
							);
						}
						close();
					},
				} );
			}

			return result;
		}, [
			isLargeViewport,
			notesDisplayMode,
			isNotesAreaOpen,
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
		hook: getCollabSidebarCommandsLoader(),
		context: 'block-editor',
	} );
}
