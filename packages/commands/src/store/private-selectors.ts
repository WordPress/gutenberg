import type { State } from './types';
import { hasActiveScope } from './utils';

/**
 * Returns whether any command loader is currently loading.
 *
 * @param {Object} state State tree.
 *
 * @return {boolean} Whether any loader is loading.
 */
export function isLoading( state: State ) {
	// A loader that unregistered mid-load never reports that it finished.
	return Object.entries( state.loaderStates ).some(
		( [ name, loading ] ) => loading && !! state.commandLoaders[ name ]
	);
}

/**
 * Returns whether the command palette is scoped to the context it was opened
 * with. It is not when nothing is registered in that context.
 *
 * @param {Object} state State tree.
 *
 * @return {boolean} Whether the palette is scoped.
 */
export function isScoped( state: State ) {
	return hasActiveScope( state );
}
