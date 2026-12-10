import type { KeyboardEvent } from 'react';
import { __experimentalListView as ListView } from '@wordpress/block-editor';
import { Button } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useRef, useState } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { Tabs } from '@wordpress/ui';
import InserterSidebar from '../inserter-sidebar';
import ListViewOutline from '../list-view-sidebar/list-view-outline';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

type OverviewTab = 'list-view' | 'outline';

/**
 * The editor's panel at the start of the canvas, opened from one button in
 * the header: inserting blocks, patterns and media, the List View of the
 * document's blocks, and its outline, a tab each.
 *
 * It shows what the editor's store says is open, the inserter or the List
 * View, so that everything else that opens either one, such as a block's
 * inserter or a shortcut, lands on the right tab.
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

	// The List View and the outline are both the store's "List View".
	const [ overviewTab, setOverviewTab ] =
		useState< OverviewTab >( 'list-view' );
	const selectedTab = isInserterOpened ? 'insert' : overviewTab;

	// Kept in state so the List View re-renders when its drop zone is set.
	const [ dropZoneElement, setDropZoneElement ] =
		useState< HTMLDivElement | null >( null );
	const panelRef = useRef< HTMLDivElement >( null );

	// Closing the panel hands focus back to the button that opens it.
	const close = useCallback( () => {
		setIsInserterOpened( false );
		setIsListViewOpened( false );
		toggleRef.current?.focus();
	}, [ setIsInserterOpened, setIsListViewOpened, toggleRef ] );

	const selectTab = ( tab: string ) => {
		if ( tab === 'insert' ) {
			// Opening the inserter closes the List View, and the reverse.
			setIsInserterOpened( true );
			return;
		}
		setOverviewTab( tab === 'outline' ? 'outline' : 'list-view' );
		setIsListViewOpened( true );
	};

	// The panel only renders while it is open, so this handles the List
	// View's shortcut from there on. Opening is left to the global shortcut.
	useShortcut( 'core/editor/toggle-list-view', () => {
		const panel = panelRef.current;
		if ( isInserterOpened || ! panel ) {
			return;
		}
		if ( panel.contains( panel.ownerDocument.activeElement ) ) {
			close();
			return;
		}
		panel.querySelector< HTMLElement >( '[role="tab"]' )?.focus();
	} );

	// Once neither is open the panel is on its way out. Showing a tab then
	// would mount the List View, which takes focus, for a moment.
	if ( ! isInserterOpened && ! isListViewOpened ) {
		return null;
	}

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
				value={ selectedTab }
				onValueChange={ selectTab }
			>
				<div className="editor-left-panel__header">
					<Tabs.List
						className="editor-left-panel__tablist"
						activateOnFocus={ false }
					>
						<Tabs.Tab value="insert">
							{ _x( 'Insert', 'panel for adding blocks' ) }
						</Tabs.Tab>
						<Tabs.Tab value="list-view">
							{ _x( 'List View', 'Post overview' ) }
						</Tabs.Tab>
						<Tabs.Tab value="outline">
							{ _x( 'Outline', 'Post overview' ) }
						</Tabs.Tab>
					</Tabs.List>
					<Button
						icon={ closeSmall }
						label={ __( 'Close' ) }
						onClick={ close }
						size="compact"
					/>
				</div>
				<Tabs.Panel
					className="editor-left-panel__panel is-insert"
					value="insert"
					tabIndex={ -1 }
				>
					<InserterSidebar />
				</Tabs.Panel>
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
		</div>
	);
}
