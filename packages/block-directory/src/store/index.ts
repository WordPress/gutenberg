import { createReduxStore, register } from '@wordpress/data';
import type { ReduxStoreConfig } from '@wordpress/data';
import reducer from './reducer';
import * as selectors from './selectors';
import * as actions from './actions';
import * as resolvers from './resolvers';
import type { BlockDirectoryState } from './types';

/**
 * Module Constants
 */
const STORE_NAME = 'core/block-directory';

/**
 * Block editor data store configuration.
 *
 * @see https://github.com/WordPress/gutenberg/blob/HEAD/packages/data/README.md#registerStore
 */
export const storeConfig: ReduxStoreConfig<
	BlockDirectoryState,
	typeof actions,
	typeof selectors
> = {
	reducer,
	selectors,
	actions,
	resolvers,
};

/**
 * Store definition for the block directory namespace.
 *
 * @see https://github.com/WordPress/gutenberg/blob/HEAD/packages/data/README.md#createReduxStore
 */
export const store = createReduxStore( STORE_NAME, storeConfig );

register( store );
