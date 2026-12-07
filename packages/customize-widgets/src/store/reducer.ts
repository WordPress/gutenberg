import { combineReducers } from '@wordpress/data';
import type { CustomizeWidgetsAction, InsertionPoint } from './types';

/**
 * Reducer tracking whether the inserter is open.
 *
 * @param state
 * @param action
 */
function blockInserterPanel(
	state: boolean | InsertionPoint = false,
	action: CustomizeWidgetsAction
) {
	switch ( action.type ) {
		case 'SET_IS_INSERTER_OPENED':
			return action.value;
	}
	return state;
}

export default combineReducers( {
	blockInserterPanel,
} );
