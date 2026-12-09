import type { DownloadableBlock } from '../../store/types';

export interface DownloadableBlockListItemProps {
	/**
	 * The block to show.
	 */
	item: DownloadableBlock;
	/**
	 * Called when the item is clicked.
	 */
	onClick: () => void;
}

/**
 * The status of a block item, which decides its label.
 */
export interface DownloadableBlockStatus {
	hasNotice: boolean;
	isInstalled: boolean;
	isInstalling: boolean;
}
