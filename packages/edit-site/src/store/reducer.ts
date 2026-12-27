import { combineReducers } from '@wordpress/data';
import type { EditSiteAction, Route } from './types';

/**
 * Reducer returning the settings.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function settings( state = {}, action: EditSiteAction ) {
	switch ( action.type ) {
		case 'UPDATE_SETTINGS':
			return {
				...state,
				...action.settings,
			};
	}

	return state;
}

/**
 * Reducer keeping track of the currently edited Post Type,
 * Post Id and the context provided to fill the content of the block editor.
 *
 * @param state  Current edited post.
 * @param action Dispatched action.
 *
 * @return Updated state.
 */
export function editedPost( state = {}, action: EditSiteAction ) {
	switch ( action.type ) {
		case 'SET_EDITED_POST':
			return {
				postType: action.postType,
				id: action.id,
				context: action.context,
			};
		case 'SET_EDITED_POST_CONTEXT':
			return {
				...state,
				context: action.context,
			};
	}

	return state;
}

/**
 * Reducer to set the save view panel open or closed.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 */
export function saveViewPanel( state = false, action: EditSiteAction ) {
	switch ( action.type ) {
		case 'SET_IS_SAVE_VIEW_OPENED':
			return action.isOpen;
	}
	return state;
}

function routes( state: Route[] = [], action: EditSiteAction ) {
	switch ( action.type ) {
		case 'REGISTER_ROUTE':
			return [ ...state, action.route ];
		case 'UNREGISTER_ROUTE':
			return state.filter( ( route ) => route.name !== action.name );
	}

	return state;
}

export default combineReducers( {
	settings,
	editedPost,
	saveViewPanel,
	routes,
} );
