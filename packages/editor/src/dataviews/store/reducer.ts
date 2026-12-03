import { combineReducers } from '@wordpress/data';

type ReduxAction = ReturnType<
	typeof import( './private-actions' ).setIsReady
>;

export type ReadyState = Record< string, Record< string, boolean > >;
export type State = {
	isReady: ReadyState;
};

function isReady( state: ReadyState = {}, action: ReduxAction ) {
	switch ( action.type ) {
		case 'SET_IS_READY':
			return {
				...state,
				[ action.kind ]: {
					...state[ action.kind ],
					[ action.name ]: true,
				},
			};
	}

	return state;
}

export default combineReducers( {
	isReady,
} );
