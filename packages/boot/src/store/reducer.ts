import type { Action } from './actions';
import type { DocumentReference, State } from './types';

function isSameDocument( a: DocumentReference, b: DocumentReference ) {
	return (
		a.postType === b.postType &&
		// A post's id is a number in one place and text in another.
		String( a.id ) === String( b.id )
	);
}

function hasDocument(
	documents: DocumentReference[],
	reference: DocumentReference
) {
	return documents.some( ( document ) =>
		isSameDocument( document, reference )
	);
}

const initialState: State = {
	views: {},
	openViewId: null,
	documentHistory: { documents: [], isSeeded: false },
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

		case 'SET_OPEN_VIEW':
			return {
				...state,
				openViewId: action.id,
			};

		case 'RECORD_EDITED_DOCUMENT': {
			const { documents } = state.documentHistory;
			// A document that is already listed keeps its place.
			if ( hasDocument( documents, action.document ) ) {
				return state;
			}
			return {
				...state,
				documentHistory: {
					...state.documentHistory,
					documents: [ action.document, ...documents ],
				},
			};
		}

		case 'LIST_DOCUMENT_FIRST':
			return {
				...state,
				documentHistory: {
					...state.documentHistory,
					documents: [
						action.document,
						...state.documentHistory.documents.filter(
							( document ) =>
								! isSameDocument( document, action.document )
						),
					],
				},
			};

		case 'SEED_DOCUMENT_HISTORY': {
			if ( state.documentHistory.isSeeded ) {
				return state;
			}
			// Documents edited before the site's own were read stay first.
			const { documents } = state.documentHistory;
			return {
				...state,
				documentHistory: {
					isSeeded: true,
					documents: [
						...documents,
						...action.documents.filter(
							( document, index, all ) =>
								! hasDocument( documents, document ) &&
								! hasDocument( all.slice( 0, index ), document )
						),
					],
				},
			};
		}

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
