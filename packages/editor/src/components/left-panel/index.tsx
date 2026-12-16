import type { KeyboardEvent } from 'react';
import { __experimentalListView as ListView } from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useRef, useState } from '@wordpress/element';
import { _x } from '@wordpress/i18n';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { Tabs } from '@wordpress/ui';
import InserterSidebar from '../inserter-sidebar';
import TrackTabList from '../track-tab-list';
import ListViewOutline from '../list-view-sidebar/list-view-outline';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

type Section = 'insert' | 'structure';
type StructureTab = 'list-view' | 'outline';

/**
 * The List View of the document's blocks and its outline, a tab each.
 *
 * @param props             Component props.
 * @param props.tab         The tab that is shown.
 * @param props.onChangeTab Called with the tab that is chosen.
 */
function Structure( {
	tab,
	onChangeTab,
}: {
	tab: StructureTab;
	onChangeTab: ( tab: StructureTab ) => void;
} ) {
	// Kept in state so the List View re-renders when its drop zone is set.
	const [ dropZoneElement, setDropZoneElement ] =
		useState< HTMLDivElement | null >( null );

	return (
		<Tabs.Root
			className="editor-left-panel__tabs"
			value={ tab }
			onValueChange={ ( value: string ) =>
				onChangeTab( value === 'outline' ? 'outline' : 'list-view' )
			}
		>
			<div className="editor-left-panel__subheader">
				<Tabs.List
					className="editor-left-panel__tablist"
					activateOnFocus={ false }
				>
					<Tabs.Tab value="list-view">
						{ _x( 'List View', 'Post overview' ) }
					</Tabs.Tab>
					<Tabs.Tab value="outline">
						{ _x( 'Outline', 'Post overview' ) }
					</Tabs.Tab>
				</Tabs.List>
			</div>
			<Tabs.Panel
				className="editor-left-panel__panel"
				value="list-view"
				tabIndex={ -1 }
			>
				<div
					className="editor-list-view-sidebar__list-view-container"
					ref={ setDropZoneElement }
				>
					<div className="editor-list-view-sidebar__list-view-panel-content">
						<ListView
							dropZoneElement={ dropZoneElement }
							focusOnMount
						/>
					</div>
				</div>
			</Tabs.Panel>
			<Tabs.Panel
				className="editor-left-panel__panel"
				value="outline"
				tabIndex={ -1 }
			>
				<div className="editor-list-view-sidebar__list-view-container">
					<ListViewOutline />
				</div>
			</Tabs.Panel>
		</Tabs.Root>
	);
}

/**
 * The editor's panel at the start of the canvas, with two sections. Insert
 * holds the inserter: blocks, patterns and media. Structure holds the List
 * View of the document's blocks and its outline. The tabs for the two take
 * the panel's whole width: the button in the editor's header shows and hides
 * the panel, and so does Escape.
 *
 * It shows what the editor's store says is open, the inserter or the List
 * View, so that everything else that opens either one, such as a block's
 * inserter or a shortcut, shows the right section.
 */
export default function LeftPanel() {
	const { isInserterOpened, isListViewOpened, toggleRef } = useSelect(
		( select ) => {
			const { getListViewToggleRef } = unlock( select( editorStore ) );
			return {
				isInserterOpened: select( editorStore ).isInserterOpened(),
				isListViewOpened: select( editorStore ).isListViewOpened(),
				toggleRef: getListViewToggleRef(),
			};
		},
		[]
	);
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );

	// Kept here so Structure comes back to the tab it was left on.
	const [ structureTab, setStructureTab ] =
		useState< StructureTab >( 'list-view' );
	const panelRef = useRef< HTMLDivElement >( null );

	// Closing the panel hands focus back to the button that shows it.
	const close = useCallback( () => {
		setIsInserterOpened( false );
		setIsListViewOpened( false );
		toggleRef.current?.focus();
	}, [ setIsInserterOpened, setIsListViewOpened, toggleRef ] );

	// The panel only renders while it is open, so this handles the List
	// View's shortcut from there on. Opening Structure is left to the global
	// shortcut, which also brings it in front of Insert.
	useShortcut( 'core/editor/toggle-list-view', () => {
		const panel = panelRef.current;
		if ( isInserterOpened || ! panel ) {
			return;
		}
		if ( panel.contains( panel.ownerDocument.activeElement ) ) {
			close();
			return;
		}
		panel
			.querySelector< HTMLElement >(
				'[role="tab"][aria-selected="true"]'
			)
			?.focus();
	} );

	// Once neither is open the panel is on its way out. Showing a section
	// then would mount the List View, which takes focus, for a moment.
	if ( ! isInserterOpened && ! isListViewOpened ) {
		return null;
	}

	const section: Section = isInserterOpened ? 'insert' : 'structure';

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="editor-left-panel"
			ref={ panelRef }
			onKeyDown={ ( event: KeyboardEvent ) => {
				if ( event.key === 'Escape' && ! event.defaultPrevented ) {
					event.preventDefault();
					close();
				}
			} }
		>
			<Tabs.Root
				className="editor-left-panel__tabs"
				value={ section }
				// The store keeps one of the two open at a time.
				onValueChange={ ( value: string ) => {
					if ( value === 'insert' ) {
						setIsInserterOpened( true );
					} else {
						setIsListViewOpened( true );
					}
				} }
			>
				<div className="editor-left-panel__header">
					<TrackTabList>
						<Tabs.Tab value="insert">
							{ _x( 'Insert', 'panel section' ) }
						</Tabs.Tab>
						<Tabs.Tab value="structure">
							{ _x( 'Structure', 'panel section' ) }
						</Tabs.Tab>
					</TrackTabList>
				</div>
				<Tabs.Panel
					className="editor-left-panel__panel"
					value="insert"
					tabIndex={ -1 }
				>
					<InserterSidebar />
				</Tabs.Panel>
				<Tabs.Panel
					className="editor-left-panel__panel"
					value="structure"
					tabIndex={ -1 }
				>
					<Structure
						tab={ structureTab }
						onChangeTab={ setStructureTab }
					/>
				</Tabs.Panel>
			</Tabs.Root>
		</div>
	);
}
