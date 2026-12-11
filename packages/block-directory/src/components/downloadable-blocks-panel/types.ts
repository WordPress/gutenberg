import type { ReactNode } from 'react';
import type { DownloadableBlock } from '../../store/types';
import type { DownloadableBlocksListProps } from '../downloadable-blocks-list/types';

export interface DownloadableBlocksPanelProps {
	onSelect: DownloadableBlocksListProps[ 'onSelect' ];
	onHover: DownloadableBlocksListProps[ 'onHover' ];
	/**
	 * Whether the search found blocks that are already installed.
	 */
	hasLocalBlocks: boolean;
	/**
	 * Whether the search value is still changing.
	 */
	isTyping: boolean;
	/**
	 * Search string.
	 */
	filterValue: string;
}

export interface DownloadableBlocksInserterPanelProps {
	children: ReactNode;
	/**
	 * The blocks that are available to install.
	 */
	downloadableItems: DownloadableBlock[];
	/**
	 * Whether the search found blocks that are already installed.
	 */
	hasLocalBlocks: boolean;
}
