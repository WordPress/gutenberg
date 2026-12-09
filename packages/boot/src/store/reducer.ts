import type { Action } from './actions';
import type { State } from './types';

const initialState: State = {
	views: {},
	isRailOpen: false,
	openViewId: null,
	menuItems: {},
	routes: [],
	dashboardLink: undefined,
	entityLinks: {},
};

export function reducer( state: State = initialState, action: Action ): State {
	switch ( action.type ) {
		case 'REGISTER_MENU_ITEM':
			return {
				...state,
				menuItems: {
					...state.menuItems,
					[ action.id ]: action.menuItem,
				},
			};

		case 'UPDATE_MENU_ITEM':
			// Updating an item that was never registered would add a partial
			// entry to the menu, which renders as an empty navigation row.
			if ( ! state.menuItems[ action.id ] ) {
				return state;
			}

			return {
				...state,
				menuItems: {
					...state.menuItems,
					[ action.id ]: {
						...state.menuItems[ action.id ],
						...action.updates,
					},
				},
			};

		case 'REGISTER_VIEW':
			return {
				...state,
				views: {
					...state.views,
					[ action.view.id ]: action.view,
				},
			};

		case 'SET_IS_RAIL_OPEN':
			return {
				...state,
				isRailOpen: action.isOpen,
				// A view's panel opens from the rail, so it closes with it.
				openViewId: action.isOpen ? state.openViewId : null,
			};

		case 'TOGGLE_RAIL':
			return {
				...state,
				isRailOpen: ! state.isRailOpen,
				openViewId: state.isRailOpen ? null : state.openViewId,
			};

		case 'SET_OPEN_VIEW':
			return {
				...state,
				openViewId: action.id,
			};

		case 'REGISTER_ROUTE':
			return {
				...state,
				routes: [ ...state.routes, action.route ],
			};

		case 'REGISTER_ENTITY_LINKS':
			return {
				...state,
				entityLinks: {
					...state.entityLinks,
					[ action.postType ]: {
						...state.entityLinks[ action.postType ],
						...action.links,
					},
				},
			};

		case 'SET_DASHBOARD_LINK':
			return {
				...state,
				dashboardLink: action.dashboardLink,
			};
	}

	return state;
}
