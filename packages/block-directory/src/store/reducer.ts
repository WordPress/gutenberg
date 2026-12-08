import { combineReducers } from '@wordpress/data';
import type { BlockDirectoryAction, BlockDirectoryState } from './types';

/**
 * Reducer returning an array of downloadable blocks.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export const downloadableBlocks = (
	state: BlockDirectoryState[ 'downloadableBlocks' ] = {},
	action: BlockDirectoryAction
) => {
	switch ( action.type ) {
		case 'FETCH_DOWNLOADABLE_BLOCKS':
			return {
				...state,
				[ action.filterValue ]: {
					isRequesting: true,
				},
			};
		case 'RECEIVE_DOWNLOADABLE_BLOCKS':
			return {
				...state,
				[ action.filterValue ]: {
					results: action.downloadableBlocks,
					isRequesting: false,
				},
			};
	}
	return state;
};

/**
 * Reducer managing the installation and deletion of blocks.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export const blockManagement = (
	state: BlockDirectoryState[ 'blockManagement' ] = {
		installedBlockTypes: [],
		isInstalling: {},
	},
	action: BlockDirectoryAction
) => {
	switch ( action.type ) {
		case 'ADD_INSTALLED_BLOCK_TYPE':
			return {
				...state,
				installedBlockTypes: [
					...state.installedBlockTypes,
					action.item,
				],
			};
		case 'REMOVE_INSTALLED_BLOCK_TYPE':
			return {
				...state,
				installedBlockTypes: state.installedBlockTypes.filter(
					( blockType ) => blockType.name !== action.item.name
				),
			};
		case 'SET_INSTALLING_BLOCK':
			return {
				...state,
				isInstalling: {
					...state.isInstalling,
					[ action.blockId ]: action.isInstalling,
				},
			};
	}
	return state;
};

/**
 * Reducer returning an object of error notices.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export const errorNotices = (
	state: BlockDirectoryState[ 'errorNotices' ] = {},
	action: BlockDirectoryAction
) => {
	switch ( action.type ) {
		case 'SET_ERROR_NOTICE':
			return {
				...state,
				[ action.blockId ]: {
					message: action.message,
					isFatal: action.isFatal,
				},
			};
		case 'CLEAR_ERROR_NOTICE':
			const { [ action.blockId ]: blockId, ...restState } = state;
			return restState;
	}
	return state;
};

export default combineReducers( {
	downloadableBlocks,
	blockManagement,
	errorNotices,
} );
