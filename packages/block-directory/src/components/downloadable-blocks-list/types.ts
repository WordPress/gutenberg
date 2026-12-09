import type { DownloadableBlock } from '../../store/types';

export interface DownloadableBlocksListProps {
	/**
	 * The blocks to list.
	 */
	items: DownloadableBlock[];
	/**
	 * Called with `null` after a block is clicked, to clear the hovered item.
	 */
	onHover?: ( item: null ) => void;
	/**
	 * Called with a block once it is installed, or right away if it already
	 * was.
	 */
	onSelect: ( item: DownloadableBlock ) => void;
}
