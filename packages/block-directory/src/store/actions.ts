import {
	store as blocksStore,
	unstable__bootstrapServerSideBlockDefinitions, // eslint-disable-line camelcase
} from '@wordpress/blocks';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';
import { loadAssets } from './load-assets';
import getPluginUrl from './utils/get-plugin-url';
import type { BlockDirectoryThunkArgs, DownloadableBlock } from './types';

/**
 * Returns an action object used in signalling that the downloadable blocks
 * have been requested and are loading.
 *
 * @param filterValue Search string.
 *
 * @return Action object.
 */
export function fetchDownloadableBlocks( filterValue: string ) {
	return { type: 'FETCH_DOWNLOADABLE_BLOCKS', filterValue };
}

/**
 * Returns an action object used in signalling that the downloadable blocks
 * have been updated.
 *
 * @param downloadableBlocks Downloadable blocks.
 * @param filterValue        Search string.
 *
 * @return Action object.
 */
export function receiveDownloadableBlocks(
	downloadableBlocks: DownloadableBlock[],
	filterValue: string
) {
	return {
		type: 'RECEIVE_DOWNLOADABLE_BLOCKS',
		downloadableBlocks,
		filterValue,
	};
}

/**
 * Action triggered to install a block plugin.
 *
 * @param block The block item returned by search.
 *
 * @return Whether the block was successfully installed & loaded.
 */
export const installBlockType =
	( block: DownloadableBlock ) =>
	async ( { registry, dispatch }: BlockDirectoryThunkArgs ) => {
		const { id, name } = block;
		let success = false;
		dispatch.clearErrorNotice( id );
		try {
			dispatch.setIsInstalling( id, true );

			// If we have a wp:plugin link, the plugin is installed but inactive.
			const url = getPluginUrl( block );
			let links = {};
			if ( url ) {
				await apiFetch( {
					method: 'PUT',
					url,
					data: { status: 'active' },
				} );
			} else {
				const response = await apiFetch< {
					_links: DownloadableBlock[ 'links' ];
				} >( {
					method: 'POST',
					path: 'wp/v2/plugins',
					data: { slug: id, status: 'active' },
				} );
				// Add the `self` link for newly-installed blocks.
				links = response._links;
			}

			dispatch.addInstalledBlockType( {
				...block,
				links: { ...block.links, ...links },
			} );

			// Ensures that the block metadata is propagated to the editor when registered on the server.
			const metadataFields = [
				'api_version',
				'title',
				'category',
				'parent',
				'ancestor',
				'icon',
				'description',
				'keywords',
				'attributes',
				'provides_context',
				'uses_context',
				'selectors',
				'supports',
				'styles',
				'example',
				'variations',
				'allowed_blocks',
				'block_hooks',
			];
			await apiFetch( {
				path: addQueryArgs( `/wp/v2/block-types/${ name }`, {
					_fields: metadataFields,
				} ),
			} )
				// Ignore when the block is not registered on the server.
				.catch( () => {} )
				.then( ( response ) => {
					if ( ! response ) {
						return;
					}
					unstable__bootstrapServerSideBlockDefinitions( {
						[ name ]: Object.fromEntries(
							Object.entries( response ).filter( ( [ key ] ) =>
								metadataFields.includes( key )
							)
						),
					} );
				} );

			await loadAssets();
			const registeredBlocks = registry
				.select( blocksStore )
				.getBlockTypes();
			if ( ! registeredBlocks.some( ( i ) => i.name === name ) ) {
				throw new Error(
					__( 'Error registering block. Try reloading the page.' )
				);
			}

			registry.dispatch( noticesStore ).createInfoNotice(
				sprintf(
					// translators: %s is the block title.
					__( 'Block %s installed and added.' ),
					block.title
				),
				{
					speak: true,
					type: 'snackbar',
				}
			);
			success = true;
		} catch ( error ) {
			const { message: errorMessage, code } = error as {
				message?: string;
				code?: string;
			};
			let message = errorMessage || __( 'An error occurred.' );

			// Errors we throw are fatal.
			let isFatal = error instanceof Error;

			// Specific API errors that are fatal.
			const fatalAPIErrors: Record< string, string > = {
				folder_exists: __(
					'This block is already installed. Try reloading the page.'
				),
				unable_to_connect_to_filesystem: __(
					'Error installing block. You can reload the page and try again.'
				),
			};

			if ( fatalAPIErrors[ code! ] ) {
				isFatal = true;
				message = fatalAPIErrors[ code! ];
			}

			dispatch.setErrorNotice( id, message, isFatal );
			registry.dispatch( noticesStore ).createErrorNotice( message, {
				speak: true,
				isDismissible: true,
			} );
		}
		dispatch.setIsInstalling( id, false );
		return success;
	};

/**
 * Action triggered to uninstall a block plugin.
 *
 * @param block The blockType object.
 */
export const uninstallBlockType =
	( block: DownloadableBlock ) =>
	async ( { registry, dispatch }: BlockDirectoryThunkArgs ) => {
		try {
			const url = getPluginUrl( block ) as string;
			await apiFetch( {
				method: 'PUT',
				url,
				data: { status: 'inactive' },
			} );
			await apiFetch( {
				method: 'DELETE',
				url,
			} );
			dispatch.removeInstalledBlockType( block );
		} catch ( error ) {
			registry
				.dispatch( noticesStore )
				.createErrorNotice(
					( error as Error ).message || __( 'An error occurred.' )
				);
		}
	};

/**
 * Returns an action object used to add a block type to the "newly installed"
 * tracking list.
 *
 * @param item The block item with the block id and name.
 *
 * @return Action object.
 */
export function addInstalledBlockType( item: DownloadableBlock ) {
	return {
		type: 'ADD_INSTALLED_BLOCK_TYPE',
		item,
	};
}

/**
 * Returns an action object used to remove a block type from the "newly installed"
 * tracking list.
 *
 * @param item The block item with the block id and name.
 *
 * @return Action object.
 */
export function removeInstalledBlockType( item: DownloadableBlock ) {
	return {
		type: 'REMOVE_INSTALLED_BLOCK_TYPE',
		item,
	};
}

/**
 * Returns an action object used to indicate install in progress.
 *
 * @param blockId
 * @param isInstalling
 *
 * @return Action object.
 */
export function setIsInstalling( blockId: string, isInstalling: boolean ) {
	return {
		type: 'SET_INSTALLING_BLOCK',
		blockId,
		isInstalling,
	};
}

/**
 * Sets an error notice to be displayed to the user for a given block.
 *
 * @param blockId The ID of the block plugin. eg: my-block
 * @param message The message shown in the notice.
 * @param isFatal Whether the user can recover from the error.
 *
 * @return Action object.
 */
export function setErrorNotice(
	blockId: string,
	message: string,
	isFatal = false
) {
	return {
		type: 'SET_ERROR_NOTICE',
		blockId,
		message,
		isFatal,
	};
}

/**
 * Sets the error notice to empty for specific block.
 *
 * @param blockId The ID of the block plugin. eg: my-block
 *
 * @return Action object.
 */
export function clearErrorNotice( blockId: string ) {
	return {
		type: 'CLEAR_ERROR_NOTICE',
		blockId,
	};
}
