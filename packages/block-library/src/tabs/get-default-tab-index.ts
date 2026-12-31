import type { Block } from '@wordpress/blocks';

/**
 * Returns the index of the default tab: the first Tab Panel marked as the
 * default tab, or the first tab when none is.
 *
 * More than one Tab Panel can be marked, for example after the default one was
 * duplicated, so the first one wins.
 *
 * @param tabPanels The core/tab-panel blocks, in order.
 * @return The index of the default tab.
 */
export default function getDefaultTabIndex( tabPanels: Block[] ): number {
	const index = tabPanels.findIndex(
		( tabPanel ) => tabPanel.attributes?.isDefault === true
	);
	return index === -1 ? 0 : index;
}
