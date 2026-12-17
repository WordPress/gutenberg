import { camelCase } from 'change-case';
import apiFetch from '@wordpress/api-fetch';
import { fetchDownloadableBlocks, receiveDownloadableBlocks } from './actions';
import type { BlockDirectoryThunkArgs, DownloadableBlock } from './types';

export const getDownloadableBlocks =
	( filterValue: string ) =>
	async ( { dispatch }: BlockDirectoryThunkArgs ) => {
		if ( ! filterValue ) {
			return;
		}

		try {
			dispatch( fetchDownloadableBlocks( filterValue ) );
			const results = await apiFetch< Record< string, unknown >[] >( {
				path: `wp/v2/block-directory/search?term=${ filterValue }`,
			} );
			const blocks = results.map( ( result ) =>
				Object.fromEntries(
					Object.entries( result ).map( ( [ key, value ] ) => [
						camelCase( key ),
						value,
					] )
				)
			);

			dispatch(
				receiveDownloadableBlocks(
					blocks as unknown as DownloadableBlock[],
					filterValue
				)
			);
		} catch {
			dispatch( receiveDownloadableBlocks( [], filterValue ) );
		}
	};
