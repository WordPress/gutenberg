import {
	BlockIcon,
	BlockInspector,
	store as blockEditorStore,
	useBlockDisplayInformation,
} from '@wordpress/block-editor';
import { createSlotFill } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { isRTL, __, _x } from '@wordpress/i18n';
import { drawerLeft, drawerRight } from '@wordpress/icons';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as interfaceStore } from '@wordpress/interface';
import { Tabs, Text } from '@wordpress/ui';
import PatternOverridesPanel from '../pattern-overrides-panel';
import PluginDocumentSettingPanel from '../plugin-document-setting-panel';
import PluginSidebar from '../plugin-sidebar';
import DataFormPostSummary from './dataform-post-summary';
import PostRevisionSummary from './post-revision-summary';
import PostTaxonomiesPanel from '../post-taxonomies/panel';
import PostTransformPanel from '../post-transform-panel';
import SidebarHeader from './header';
import TemplateActionsPanel from '../template-actions-panel';
import TemplateContentPanel from '../template-content-panel';
import TemplatePartContentPanel from '../template-part-content-panel';
import RevisionBlockDiffPanel from '../revision-block-diff';
import useAutoSwitchEditorSidebars from '../provider/use-auto-switch-editor-sidebars';
import { sidebars } from './constants';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

const SIDEBAR_ACTIVE_BY_DEFAULT = true;

/*
 * Where the document's settings show when they aren't in the sidebar, such as
 * a view of the site editor's left column.
 */
const { Fill: DocumentSettingsFill, Slot: DocumentSettingsSlot } =
	createSlotFill( Symbol( 'EditorDocumentSettings' ) );
export { DocumentSettingsSlot };

/**
 * The block sidebar's heading: the selected block's icon and name, or "Block"
 * with no single block selected.
 */
function BlockSidebarHeading() {
	const clientId = useSelect( ( select ) => {
		const ids = select( blockEditorStore ).getSelectedBlockClientIds();
		return ids.length === 1 ? ids[ 0 ] : null;
	}, [] );
	const blockInformation = useBlockDisplayInformation( clientId );
	return (
		<Text
			variant="heading-md"
			render={ <h2 className="editor-sidebar__block-heading" /> }
		>
			{ blockInformation && (
				<BlockIcon icon={ blockInformation.icon } showColors />
			) }
			{ blockInformation
				? blockInformation.name || blockInformation.title
				: __( 'Block' ) }
		</Text>
	);
}

/**
 * The editor's settings sidebar: the document's settings and the selected
 * block's. With `isDocumentInRail`, the document's settings go to
 * `DocumentSettingsSlot` instead, and the sidebar is the block's alone.
 *
 * @param {Object}                         props                   Component props.
 * @param {Array}                          props.extraPanels       More panels for the document.
 * @param {( ...args: unknown[] ) => void} props.onActionPerformed Called after a document action.
 * @param {boolean}                        props.isDocumentInRail  Whether the document's settings
 *                                                                 show elsewhere.
 */
function Sidebar( { extraPanels, onActionPerformed, isDocumentInRail } ) {
	useAutoSwitchEditorSidebars( ! isDocumentInRail );

	const { tabName, keyboardShortcut, isRevisionsMode } = useSelect(
		( select ) => {
			const shortcut = select(
				keyboardShortcutsStore
			).getShortcutRepresentation( 'core/editor/toggle-sidebar' );

			const sidebar =
				select( interfaceStore ).getActiveComplementaryArea( 'core' );
			const _isEditorSidebarOpened = [
				sidebars.block,
				sidebars.document,
			].includes( sidebar );
			let _tabName = sidebar;
			if ( ! _isEditorSidebarOpened ) {
				_tabName = select( blockEditorStore ).getBlockSelectionStart()
					? sidebars.block
					: sidebars.document;
			}

			return {
				tabName: _tabName,
				keyboardShortcut: shortcut,
				isRevisionsMode: unlock(
					select( editorStore )
				).isRevisionsMode(),
			};
		},
		[]
	);

	const { enableComplementaryArea } = useDispatch( interfaceStore );

	function onTabSelect( newSelectedTabId ) {
		enableComplementaryArea( 'core', newSelectedTabId );
	}

	let tabContent;
	if ( isRevisionsMode ) {
		tabContent = <PostRevisionSummary />;
	} else {
		tabContent = (
			<>
				<DataFormPostSummary onActionPerformed={ onActionPerformed } />
				<PluginDocumentSettingPanel.Slot />
				<TemplateContentPanel />
				{
					// In a rail, the document's Design view has these.
					! isDocumentInRail && <TemplateActionsPanel />
				}
				<TemplatePartContentPanel />
				{ ! isDocumentInRail && <PostTransformPanel /> }
				<PostTaxonomiesPanel />
				<PatternOverridesPanel />
				{ extraPanels }
			</>
		);
	}

	if ( isDocumentInRail ) {
		return (
			<>
				<DocumentSettingsFill>{ tabContent }</DocumentSettingsFill>
				<PluginSidebar
					identifier={ sidebars.block }
					header={ <BlockSidebarHeading /> }
					closeLabel={ __( 'Close Settings' ) }
					className="editor-sidebar__panel"
					headerClassName="editor-sidebar__panel-tabs"
					title={ _x( 'Settings', 'panel button label' ) }
					toggleShortcut={ keyboardShortcut }
					icon={ isRTL() ? drawerLeft : drawerRight }
					isActiveByDefault={ SIDEBAR_ACTIVE_BY_DEFAULT }
				>
					<BlockInspector />
					{ isRevisionsMode && <RevisionBlockDiffPanel /> }
				</PluginSidebar>
			</>
		);
	}

	return (
		<PluginSidebar
			identifier={ tabName }
			header={ <SidebarHeader /> }
			closeLabel={ __( 'Close Settings' ) }
			className="editor-sidebar__panel"
			headerClassName="editor-sidebar__panel-tabs"
			title={
				/* translators: button label text should, if possible, be under 16 characters. */
				_x( 'Settings', 'panel button label' )
			}
			toggleShortcut={ keyboardShortcut }
			icon={ isRTL() ? drawerLeft : drawerRight }
			isActiveByDefault={ SIDEBAR_ACTIVE_BY_DEFAULT }
			// Makes `Tabs.Root` the container, so the tab list passed as
			// `header` and the panels below share a subtree across the fill.
			render={
				<Tabs.Root value={ tabName } onValueChange={ onTabSelect } />
			}
		>
			<Tabs.Panel value={ sidebars.document } tabIndex={ -1 }>
				{ tabContent }
			</Tabs.Panel>
			<Tabs.Panel value={ sidebars.block } tabIndex={ -1 }>
				<BlockInspector />
				{ isRevisionsMode && <RevisionBlockDiffPanel /> }
			</Tabs.Panel>
		</PluginSidebar>
	);
}

export default Sidebar;
