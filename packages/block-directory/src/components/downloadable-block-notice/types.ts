import type { DownloadableBlock } from '../../store/types';

export interface DownloadableBlockNoticeProps {
	/**
	 * The block to show the error notice of.
	 */
	block: DownloadableBlock;
}
