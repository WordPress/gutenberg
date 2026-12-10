import type { State } from './types';

/**
 * Returns whether the rail stays on screen.
 *
 * @param state Store state.
 * @return Whether the rail stays on screen.
 */
export function isRailOpen( state: State ) {
	return state.isRailOpen;
}

/**
 * Returns the rail view that is open in the panel beside it.
 *
 * @param state Store state.
 * @return The view's id, or `null` when none is open.
 */
export function getOpenViewId( state: State ) {
	return state.openViewId;
}
