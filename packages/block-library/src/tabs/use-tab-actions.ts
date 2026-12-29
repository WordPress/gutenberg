import { createBlock } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry } from '@wordpress/data';
import getDefaultTabIndex from './get-default-tab-index';
import type { TabActions, TabsAttributes } from './types';

/**
 * Provides callbacks to insert, remove and move tabs for a tabs block.
 *
 * The hook intentionally avoids subscribing to the store: all data is derived
 * lazily inside the callbacks via `registry.select`, so consumers don't
 * re-render when the tab structure changes.
 *
 * @param tabsClientId The client ID of the parent tabs block.
 * @return Tab action callbacks.
 */
export default function useTabActions(
	tabsClientId: string | null
): TabActions {
	const registry = useRegistry();
	const {
		insertBlock,
		removeBlock,
		moveBlocksToPosition,
		updateBlockAttributes,
	} = useDispatch( blockEditorStore );

	// Derive the current tabs state at call time without subscribing.
	const getTabsState = () => {
		const { getBlocks, getBlockAttributes } =
			registry.select( blockEditorStore );

		const tabsAttributes = (
			tabsClientId ? getBlockAttributes( tabsClientId ) : undefined
		) as Partial< TabsAttributes > | undefined;
		const tabPanels = tabsClientId
			? getBlocks( tabsClientId ).find(
					( block ) => block.name === 'core/tab-panels'
				)
			: undefined;

		const tabPanelBlocks = tabPanels?.innerBlocks ?? [];

		return {
			tabPanelsClientId: tabPanels?.clientId ?? null,
			tabPanelBlocks,
			activeIndex:
				tabsAttributes?.editorActiveTabIndex ??
				getDefaultTabIndex( tabPanelBlocks ),
		};
	};

	// Insert a new tab and make it active. Defaults to appending at the end.
	const insertTab = ( atIndex?: number ) => {
		const { tabPanelsClientId, tabPanelBlocks } = getTabsState();
		if ( ! tabPanelsClientId ) {
			return;
		}

		// Leave the active tab alone when a tab panel can't be inserted, as
		// `insertBlock()` would then do nothing.
		const { canInsertBlockType } = registry.select( blockEditorStore );
		if ( ! canInsertBlockType( 'core/tab-panel', tabPanelsClientId ) ) {
			return;
		}

		const newIndex = atIndex ?? tabPanelBlocks.length;

		// Batch the changes into a single undo step.
		registry.batch( () => {
			// Switch editor to the new tab.
			updateBlockAttributes( tabsClientId!, {
				editorActiveTabIndex: newIndex,
			} );
			insertBlock(
				createBlock( 'core/tab-panel' ),
				newIndex,
				tabPanelsClientId,
				false
			);
		} );
	};

	// Remove a tab and move the active tab to an adjacent one. Defaults to the
	// currently active tab.
	const removeTab = ( atIndex?: number ) => {
		const { tabPanelBlocks, activeIndex } = getTabsState();
		const tabCount = tabPanelBlocks.length;
		if ( tabCount <= 1 ) {
			return;
		}

		const removeIndex = atIndex ?? activeIndex;
		const target = tabPanelBlocks[ removeIndex ];
		if ( ! target ) {
			return;
		}

		// Calculate new active index after removal.
		const newActiveIndex =
			removeIndex >= tabCount - 1 ? tabCount - 2 : removeIndex;

		// Batch the changes into a single undo step.
		registry.batch( () => {
			removeBlock( target.clientId, false );

			// The tab panel stays when it's locked, or while the editor asks
			// to confirm removing a block inside it, such as a Query Loop in
			// a template. Only update the tabs once the tab panel is gone.
			const { getBlock } = registry.select( blockEditorStore );
			if ( getBlock( target.clientId ) ) {
				return;
			}

			// Switch editor to the adjacent tab.
			updateBlockAttributes( tabsClientId!, {
				editorActiveTabIndex: newActiveIndex,
			} );
		} );
	};

	// Move the active tab one position left or right by reordering the
	// underlying tab-panel. The tab-list labels follow their panel
	// automatically via useTabListItemsSync.
	const moveTab = ( direction: number ) => {
		const { tabPanelsClientId, tabPanelBlocks, activeIndex } =
			getTabsState();
		if ( ! tabPanelsClientId ) {
			return;
		}

		const toIndex = activeIndex + direction;
		const target = tabPanelBlocks[ activeIndex ];
		if ( ! target || toIndex < 0 || toIndex >= tabPanelBlocks.length ) {
			return;
		}

		// Leave the active tab alone when the tab panel can't be moved, for
		// example when it's locked, as `moveBlocksToPosition()` would then do
		// nothing.
		const { canMoveBlock } = registry.select( blockEditorStore );
		if ( ! canMoveBlock( target.clientId ) ) {
			return;
		}

		// Batch the changes into a single undo step.
		registry.batch( () => {
			// Switch editor to the moved tab.
			updateBlockAttributes( tabsClientId!, {
				editorActiveTabIndex: toIndex,
			} );
			moveBlocksToPosition(
				[ target.clientId ],
				tabPanelsClientId,
				tabPanelsClientId,
				toIndex
			);
		} );
	};

	return { insertTab, removeTab, moveTab };
}
