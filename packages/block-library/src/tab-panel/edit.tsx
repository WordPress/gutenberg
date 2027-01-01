import {
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import type { BlockEditProps } from '@wordpress/blocks';
import Controls from './controls';
import getDefaultTabIndex from '../tabs/get-default-tab-index';
import type { TabsAttributes } from '../tabs/types';
import type { TabPanelAttributes } from './types';

export default function Edit( {
	clientId,
	isSelected,
}: BlockEditProps< TabPanelAttributes > ) {
	const {
		defaultTabIndex,
		editorActiveTabIndex,
		blockIndex,
		hasInnerBlocksSelected,
		tabsClientId,
		tabCount,
	} = useSelect(
		( select ) => {
			const {
				getBlockRootClientId,
				getBlockIndex,
				hasSelectedInnerBlock,
				getBlockAttributes,
				getBlocks,
			} = select( blockEditorStore );

			// Get the tab-panel parent first
			const tabPanelsClientId = getBlockRootClientId( clientId );
			// Then get the tabs parent
			const _tabsClientId = getBlockRootClientId( tabPanelsClientId! );

			// Read the editor's active tab directly from the tabs block.
			const tabsAttributes = ( getBlockAttributes( _tabsClientId! ) ??
				{} ) as Partial< TabsAttributes >;

			// Get data about this instance of core/tab.
			const _blockIndex = getBlockIndex( clientId );
			const _hasInnerBlocksSelected = hasSelectedInnerBlock(
				clientId,
				true
			);

			const tabPanels = getBlocks( tabPanelsClientId );

			return {
				defaultTabIndex: getDefaultTabIndex( tabPanels ),
				editorActiveTabIndex: tabsAttributes.editorActiveTabIndex,
				blockIndex: _blockIndex,
				hasInnerBlocksSelected: _hasInnerBlocksSelected,
				tabsClientId: _tabsClientId,
				tabCount: tabPanels.length,
			};
		},
		[ clientId ]
	);

	// Fall back to the first tab when the index points past the last tab,
	// matching the front end.
	const activeIndex = editorActiveTabIndex ?? defaultTabIndex;
	const effectiveActiveIndex = activeIndex < tabCount ? activeIndex : 0;

	const { updateBlockAttributes, __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );

	// Sync editorActiveTabIndex when this tab is selected directly
	useEffect( () => {
		// Only update if this tab is selected and not already the active index
		const isTabSelected = isSelected || hasInnerBlocksSelected;
		if (
			isTabSelected &&
			tabsClientId &&
			effectiveActiveIndex !== blockIndex
		) {
			// Mark as non-persistent so it doesn't add to undo history
			__unstableMarkNextChangeAsNotPersistent();
			updateBlockAttributes( tabsClientId, {
				editorActiveTabIndex: blockIndex,
			} );
		}
	}, [
		isSelected,
		hasInnerBlocksSelected,
		tabsClientId,
		effectiveActiveIndex,
		blockIndex,
		updateBlockAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	// Determine if this is the currently active tab (for editor visibility)
	const isActiveTab = effectiveActiveIndex === blockIndex;

	// Determine if this is the default tab (for the "Default Tab" toggle in controls)
	const isDefaultTab = defaultTabIndex === blockIndex;

	// Visible when selected, containing the selection, or the active tab.
	const isSelectedTab = isSelected || hasInnerBlocksSelected || isActiveTab;

	const blockProps = useBlockProps( {
		hidden: ! isSelectedTab,
		tabIndex: isSelectedTab ? 0 : -1,
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {} );

	return (
		<section { ...innerBlocksProps }>
			<Controls
				clientId={ clientId }
				tabsClientId={ tabsClientId }
				blockIndex={ blockIndex }
				isDefaultTab={ isDefaultTab }
			/>
			{ isSelectedTab && innerBlocksProps.children }
		</section>
	);
}
