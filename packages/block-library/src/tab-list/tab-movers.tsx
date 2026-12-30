import { __, isRTL } from '@wordpress/i18n';
import {
	BlockControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { ToolbarButton } from '@wordpress/components';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { useSelect } from '@wordpress/data';
import useTabActions from '../tabs/use-tab-actions';
import getDefaultTabIndex from '../tabs/get-default-tab-index';
import type { TabsAttributes } from '../tabs/types';
import type { TabMoversProps } from './types';

/**
 * Block toolbar buttons that reorder the active tab one position before or after.
 * Reordering acts on the underlying core/tab-panel blocks; the tab-list labels
 * follow their panel automatically via useTabListItemsSync. The buttons are
 * disabled at the first/last position.
 *
 * @param props              Component props.
 * @param props.tabsClientId The client ID of the parent tabs block.
 * @return The toolbar control element.
 */
export default function TabMovers( { tabsClientId }: TabMoversProps ) {
	const { moveTab } = useTabActions( tabsClientId );
	const { tabCount, activeIndex } = useSelect(
		( select ) => {
			if ( ! tabsClientId ) {
				return { tabCount: 0, activeIndex: 0 };
			}
			const { getBlocks, getBlockAttributes } =
				select( blockEditorStore );
			const tabsAttributes = getBlockAttributes(
				tabsClientId
			) as Partial< TabsAttributes > | null;
			const tabPanels = getBlocks( tabsClientId ).find(
				( block ) => block.name === 'core/tab-panels'
			);
			const tabPanelBlocks = tabPanels?.innerBlocks ?? [];
			return {
				tabCount: tabPanelBlocks.length,
				activeIndex:
					tabsAttributes?.editorActiveTabIndex ??
					getDefaultTabIndex( tabPanelBlocks ),
			};
		},
		[ tabsClientId ]
	);

	return (
		<BlockControls group="parent">
			<ToolbarButton
				className="wp-block-tab-list__mover-button"
				icon={ isRTL() ? chevronRight : chevronLeft }
				label={ __( 'Move tab before' ) }
				onClick={ () => moveTab( -1 ) }
				disabled={ activeIndex <= 0 }
				accessibleWhenDisabled
			/>
			<ToolbarButton
				className="wp-block-tab-list__mover-button"
				icon={ isRTL() ? chevronLeft : chevronRight }
				label={ __( 'Move tab after' ) }
				onClick={ () => moveTab( 1 ) }
				disabled={ activeIndex >= tabCount - 1 }
				accessibleWhenDisabled
			/>
		</BlockControls>
	);
}
