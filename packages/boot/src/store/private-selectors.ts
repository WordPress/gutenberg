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

/**
 * Returns the documents edited on this visit and, after them, the ones the
 * site edited most recently before it.
 *
 * @param state Store state.
 * @return The documents and whether the site's own have been added.
 */
export function getDocumentHistory( state: State ) {
	return state.documentHistory;
}
