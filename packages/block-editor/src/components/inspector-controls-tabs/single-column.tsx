import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { PanelBody } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { TAB_LIST_VIEW, TAB_SETTINGS, TAB_STYLES } from './utils';
import StylesTab, { SectionStyleControls } from './styles-tab';
import BlockStyles from '../block-styles';
import { PrivateListView } from '../list-view';
import AdvancedControls from './advanced-controls-panel';
import InspectorControls from '../inspector-controls';
import { unlock } from '../../lock-unlock';
import { store as blockEditorStore } from '../../store';
import type { InspectorControlsSingleColumnProps } from './types';

/**
 * Renders every inspector group in one list instead of splitting them
 * into tabs. Panels are ordered by what they describe: the block's own
 * controls first (content, list, settings), then its styles, then the
 * Advanced panel.
 *
 * The `content` group still acts as the allowlist for pattern editing:
 * other groups render nothing there, so the same list simply shows fewer
 * panels.
 *
 * @param props                  Component props.
 * @param props.blockName        The name of the selected block.
 * @param props.clientId         The client ID of the selected block.
 * @param props.hasBlockStyles   Whether the block has style variations.
 * @param props.isSectionBlock   Whether the block is a section block.
 * @param props.contentClientIds The client IDs of a section's content blocks.
 * @param props.tabs             The tabs the block would show.
 */
export default function InspectorControlsSingleColumn( {
	blockName,
	clientId,
	hasBlockStyles,
	isSectionBlock,
	contentClientIds,
	tabs,
}: InspectorControlsSingleColumnProps ) {
	const { requestedTab, isContentOnly } = useSelect(
		( select ) => {
			const { getRequestedInspectorTab, getBlockEditingMode } = unlock(
				select( blockEditorStore )
			);
			return {
				requestedTab: getRequestedInspectorTab(),
				isContentOnly:
					getBlockEditingMode( clientId ) === 'contentOnly',
			};
		},
		[ clientId ]
	);
	const {
		__unstableSetOpenListViewPanel: setOpenListViewPanel,
		__unstableIncrementListViewExpandRevision:
			incrementListViewExpandRevision,
		__unstableSetAllListViewPanelsOpen: setAllListViewPanelsOpen,
	} = useDispatch( blockEditorStore );
	const { clearRequestedInspectorTab } = unlock(
		useDispatch( blockEditorStore )
	);

	// The list group is always visible, so open its panels for each block,
	// as selecting the List View tab would.
	useEffect( () => {
		setAllListViewPanelsOpen();
		incrementListViewExpandRevision();
	}, [
		clientId,
		setAllListViewPanelsOpen,
		incrementListViewExpandRevision,
	] );

	// There are no tabs to switch to. Honor a request to open a List View
	// panel, then clear the request so it doesn't linger.
	useEffect( () => {
		if ( ! requestedTab ) {
			return;
		}
		if (
			requestedTab.tabName === TAB_LIST_VIEW.name &&
			requestedTab.options?.openPanel
		) {
			setOpenListViewPanel( requestedTab.options.openPanel );
			incrementListViewExpandRevision();
		}
		clearRequestedInspectorTab();
	}, [
		requestedTab,
		setOpenListViewPanel,
		incrementListViewExpandRevision,
		clearRequestedInspectorTab,
	] );

	// Show the same panels the tabs would. Styles and Advanced appear only
	// when their tab would, except that a lone tab stacks every group, as
	// the inspector does without tabs. Section blocks, such as a template's
	// blocks while editing a page, don't get the stacked groups.
	const hasTab = ( name: string ) =>
		tabs.some( ( tab ) => tab.name === name );
	// A block drilled in to inside a pattern only shows what can be edited
	// there: its content and list. The pattern keeps its own styles.
	const isDrilledIn = isContentOnly && ! isSectionBlock;
	const isStacked = tabs.length === 1 && ! isSectionBlock;
	const showStyles =
		( hasTab( TAB_STYLES.name ) || isStacked ) && ! isDrilledIn;
	const showAdvanced =
		( hasTab( TAB_SETTINGS.name ) || isStacked ) && ! isDrilledIn;

	// A pattern orders its panels by what they affect, from the pattern as
	// a whole to its blocks: its own styles and controls, then its content,
	// then styles for the kinds of blocks it holds. Template parts keep the
	// full set of panels, in the usual order.
	const isPattern = isSectionBlock && blockName !== 'core/template-part';
	const showPatternStyles = isPattern && showStyles;
	const ownControls = (
		<>
			<InspectorControls.Slot group="content" />
			<InspectorControls.Slot group="list" />
			<InspectorControls.Slot />
			<InspectorControls.Slot group="bindings" />
		</>
	);

	return (
		<div className="block-editor-block-inspector__single-column">
			{ showPatternStyles && (
				<>
					{ hasBlockStyles && (
						// A pattern is a single selection, so its props are set.
						<BlockStyles clientId={ clientId as string } />
					) }
					<SectionStyleControls
						blockName={ blockName as string }
						clientId={ clientId as string }
						contentClientIds={ contentClientIds ?? [] }
						panels={ [ 'background', 'typography' ] }
					/>
				</>
			) }
			{ isPattern && ownControls }
			{ /* A pattern's content blocks form one tree, so a block with its
			own List View, such as Buttons, lists its items in place instead
			of in a panel of its own. Selecting a block drills the inspector
			in to it. */ }
			{ isSectionBlock && !! contentClientIds?.length && (
				<PanelBody title={ __( 'Content' ) }>
					<PrivateListView
						rootClientId={ clientId }
						isExpanded
						// A pattern takes no new blocks, but blocks with
						// their own List View, such as Buttons, do.
						showListViewBlockAppenders
						description={ __( 'Content' ) }
					/>
				</PanelBody>
			) }
			{ ! isPattern && ownControls }
			{ showPatternStyles && (
				<SectionStyleControls
					blockName={ blockName as string }
					clientId={ clientId as string }
					contentClientIds={ contentClientIds ?? [] }
					panels={ [ 'elements' ] }
				/>
			) }
			{ showStyles && ! isPattern && (
				<StylesTab
					blockName={ blockName }
					clientId={ clientId }
					hasBlockStyles={ hasBlockStyles }
					isSectionBlock={ isSectionBlock }
					contentClientIds={ contentClientIds }
				/>
			) }
			{ showAdvanced && !! blockName && <AdvancedControls /> }
		</div>
	);
}
