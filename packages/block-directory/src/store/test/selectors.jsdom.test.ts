import { describe, expect, it, vi } from 'vitest';
import {
	blockListIds,
	blockListNameMap,
	blockTypeInstalled,
	blockTypeUnused,
	downloadableBlock,
} from './fixtures';
import {
	getDownloadableBlocks,
	getErrorNotices,
	getErrorNoticeForBlock,
	getInstalledBlockTypes,
	getNewBlockTypes,
	getUnusedBlockTypes,
	isInstalling,
	isRequestingDownloadableBlocks,
} from '../selectors';
import type { BlockDirectoryState } from '../types';

describe( 'selectors', () => {
	describe( 'getInstalledBlockTypes', () => {
		it( 'should retrieve the block types that are installed', () => {
			const blockTypes = [ 'fake-type' ];
			const state = {
				blockManagement: {
					installedBlockTypes: blockTypes,
				},
			} as unknown as BlockDirectoryState;
			const installedBlockTypes = getInstalledBlockTypes( state );
			expect( installedBlockTypes ).toEqual( blockTypes );
		} );
	} );

	describe( 'isRequestingDownloadableBlocks', () => {
		it( 'should return false if no requests have been made for the block', () => {
			const filterValue = 'Awesome Block';

			const state = {
				downloadableBlocks: {},
			} as BlockDirectoryState;
			const isRequesting = isRequestingDownloadableBlocks(
				state,
				filterValue
			);

			expect( isRequesting ).toEqual( false );
		} );

		it( 'should return false if there are no pending requests for the block', () => {
			const filterValue = 'Awesome Block';

			const state = {
				downloadableBlocks: {
					[ filterValue ]: {
						isRequesting: false,
					},
				},
			} as unknown as BlockDirectoryState;
			const isRequesting = isRequestingDownloadableBlocks(
				state,
				filterValue
			);

			expect( isRequesting ).toEqual( false );
		} );

		it( 'should return true if the block has a pending request', () => {
			const filterValue = 'Awesome Block';

			const state = {
				downloadableBlocks: {
					[ filterValue ]: {
						isRequesting: true,
					},
					'previous-search-keyword': {
						isRequesting: false,
					},
				},
			} as unknown as BlockDirectoryState;
			const isRequesting = isRequestingDownloadableBlocks(
				state,
				filterValue
			);

			expect( isRequesting ).toEqual( true );
		} );
	} );

	describe( 'getNewBlockTypes', () => {
		it( 'should retrieve the block types that are installed and in the post content', () => {
			getNewBlockTypes.registry = {
				select: vi.fn( () => ( {
					getBlockName: ( clientId: number ) =>
						blockListNameMap[ clientId ],
					getClientIdsWithDescendants: () => blockListIds,
				} ) ),
			};
			const state = {
				blockManagement: {
					installedBlockTypes: [
						blockTypeInstalled,
						blockTypeUnused,
					],
				},
			} as BlockDirectoryState;
			const blockTypes = getNewBlockTypes( state );
			expect( blockTypes ).toHaveLength( 1 );
			expect( blockTypes[ 0 ] ).toEqual( blockTypeInstalled );
		} );

		it( 'should return an empty array if no blocks are used', () => {
			getNewBlockTypes.registry = {
				select: vi.fn( () => ( {
					getBlockName: ( clientId: number ) =>
						blockListNameMap[ clientId ],
					getClientIdsWithDescendants: () => [],
				} ) ),
			};
			const state = {
				blockManagement: {
					installedBlockTypes: [
						blockTypeInstalled,
						blockTypeUnused,
					],
				},
			} as BlockDirectoryState;
			const blockTypes = getNewBlockTypes( state );
			expect( blockTypes ).toHaveLength( 0 );
		} );
	} );

	describe( 'getUnusedBlockTypes', () => {
		it( 'should retrieve the block types that are installed but not used', () => {
			getUnusedBlockTypes.registry = {
				select: vi.fn( () => ( {
					getBlockName: ( clientId: number ) =>
						blockListNameMap[ clientId ],
					getClientIdsWithDescendants: () => blockListIds,
				} ) ),
			};
			const state = {
				blockManagement: {
					installedBlockTypes: [
						blockTypeInstalled,
						blockTypeUnused,
					],
				},
			} as BlockDirectoryState;
			const blockTypes = getUnusedBlockTypes( state );
			expect( blockTypes ).toHaveLength( 1 );
			expect( blockTypes[ 0 ] ).toEqual( blockTypeUnused );
		} );

		it( 'should return all block types if no blocks are used', () => {
			getUnusedBlockTypes.registry = {
				select: vi.fn( () => ( {
					getBlockName: ( clientId: number ) =>
						blockListNameMap[ clientId ],
					getClientIdsWithDescendants: () => [],
				} ) ),
			};
			const state = {
				blockManagement: {
					installedBlockTypes: [
						blockTypeInstalled,
						blockTypeUnused,
					],
				},
			} as BlockDirectoryState;
			const blockTypes = getUnusedBlockTypes( state );
			expect( blockTypes ).toHaveLength( 2 );
		} );
	} );

	describe( 'getErrorNotices', () => {
		const state = {
			errorNotices: {
				'block/has-error': 'Error notice',
			},
		} as unknown as BlockDirectoryState;

		it( 'should retrieve all error notices', () => {
			const errorNotices = getErrorNotices( state );
			expect( errorNotices ).toEqual( {
				'block/has-error': 'Error notice',
			} );
		} );
	} );

	describe( 'getErrorNoticeForBlock', () => {
		const state = {
			errorNotices: {
				'block/has-error': {
					message: 'Error notice',
					isFatal: false,
				},
			},
		} as unknown as BlockDirectoryState;

		it( 'should retrieve the error notice for a block that has one', () => {
			const errorNotice = getErrorNoticeForBlock(
				state,
				'block/has-error'
			);
			expect( errorNotice ).toEqual(
				state.errorNotices[ 'block/has-error' ]
			);
		} );

		it( "should retrieve no error notice for a block that doesn't have one", () => {
			const errorNotice = getErrorNoticeForBlock(
				state,
				'block/no-error'
			);
			expect( errorNotice ).toEqual( undefined );
		} );
	} );

	describe( 'getDownloadableBlocks', () => {
		const state = {
			downloadableBlocks: {
				boxer: {
					results: [ downloadableBlock ],
				},
			},
		} as unknown as BlockDirectoryState;

		it( 'should get the list of available blocks for a query', () => {
			const blocks = getDownloadableBlocks( state, 'boxer' );
			expect( blocks ).toHaveLength( 1 );
		} );

		it( 'should get an empty array if no matching query is found', () => {
			const blocks = getDownloadableBlocks( state, 'not-found' );
			expect( blocks ).toEqual( [] );
		} );
	} );

	describe( 'isInstalling', () => {
		const BLOCK_1_ID = 'box-block-id';
		const BLOCK_2_ID = 'image-slider-id';

		const state = {
			blockManagement: {
				isInstalling: {
					[ BLOCK_1_ID ]: true,
					[ BLOCK_2_ID ]: false,
				},
			},
		} as unknown as BlockDirectoryState;

		it( 'should reflect that the block is installing', () => {
			expect( isInstalling( state, BLOCK_1_ID ) ).toBeTruthy();
		} );

		it( 'should reflect that the block is not installing', () => {
			expect( isInstalling( state, 'not-in-state' ) ).toBeFalsy();
			expect( isInstalling( state, BLOCK_2_ID ) ).toBeFalsy();
		} );
	} );
} );
