import type { State } from './types';

/**
 * Returns the rail view that is open in the panel beside it.
 *
 * @param state Store state.
 * @return The view's id, or `null` when none is open.
 */
export function getOpenViewId( state: State ) {
	return state.openViewId;
}
