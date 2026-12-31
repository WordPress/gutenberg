import type { ThunkArgs } from '@wordpress/data';
import type { store } from '.';

/**
 * A block from the block directory, as the search endpoint returns it, with
 * its keys in camel case. Only the fields this package reads are listed.
 */
export interface DownloadableBlock {
	/**
	 * The ID of the block plugin. eg: my-block
	 */
	id: string;
	/**
	 * The block name, in `namespace/block-name` format.
	 */
	name: string;
	/**
	 * The block title.
	 */
	title: string;
	/**
	 * A short description of the block.
	 */
	description: string;
	/**
	 * The name of the block author.
	 */
	author: string;
	/**
	 * The block icon: a Dashicon name or an image URL.
	 */
	icon: string;
	/**
	 * The star rating of the block, out of 5.
	 */
	rating: number;
	/**
	 * The number of ratings.
	 */
	ratingCount: number;
	/**
	 * The REST API links of the block plugin.
	 */
	links: Record< string, Array< { href: string } > >;
}

/**
 * The search results for a filter value.
 */
export interface DownloadableBlocksQuery {
	isRequesting: boolean;
	results?: DownloadableBlock[];
}

/**
 * An error notice shown for a block.
 */
export interface ErrorNotice {
	/**
	 * The message shown in the notice.
	 */
	message: string;
	/**
	 * Whether the user can recover from the error.
	 */
	isFatal: boolean;
}

export interface BlockDirectoryState {
	downloadableBlocks: Record< string, DownloadableBlocksQuery >;
	blockManagement: {
		installedBlockTypes: DownloadableBlock[];
		isInstalling: Record< string, boolean >;
	};
	errorNotices: Record< string, ErrorNotice >;
}

export type BlockDirectoryAction =
	| { type: 'FETCH_DOWNLOADABLE_BLOCKS'; filterValue: string }
	| {
			type: 'RECEIVE_DOWNLOADABLE_BLOCKS';
			downloadableBlocks: DownloadableBlock[];
			filterValue: string;
	  }
	| { type: 'ADD_INSTALLED_BLOCK_TYPE'; item: DownloadableBlock }
	| { type: 'REMOVE_INSTALLED_BLOCK_TYPE'; item: DownloadableBlock }
	| { type: 'SET_INSTALLING_BLOCK'; blockId: string; isInstalling: boolean }
	| {
			type: 'SET_ERROR_NOTICE';
			blockId: string;
			message: string;
			isFatal: boolean;
	  }
	| { type: 'CLEAR_ERROR_NOTICE'; blockId: string };

/**
 * A stylesheet or script element, with the attributes that `loadAsset` copies.
 */
export type AssetElement = HTMLElement &
	Partial< Record< 'id' | 'rel' | 'src' | 'href' | 'type', string > >;

export type BlockDirectoryThunkArgs = ThunkArgs< typeof store >;
