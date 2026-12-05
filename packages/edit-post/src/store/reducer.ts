import { combineReducers } from '@wordpress/data';
import type { EditPostAction, MetaBox, MetaBoxesPerLocation } from './types';

/**
 * Reducer keeping track of the meta boxes isSaving state.
 * A "true" value means the meta boxes saving request is in-flight.
 *
 *
 * @param state  Previous state.
 * @param action Action Object.
 *
 * @return Updated state.
 */
export function isSavingMetaBoxes( state = false, action: EditPostAction ) {
	switch ( action.type ) {
		case 'REQUEST_META_BOX_UPDATES':
			return true;
		case 'META_BOX_UPDATES_SUCCESS':
		case 'META_BOX_UPDATES_FAILURE':
			return false;
		default:
			return state;
	}
}

function mergeMetaboxes( metaboxes: MetaBox[] = [], newMetaboxes: MetaBox[] ) {
	const mergedMetaboxes = [ ...metaboxes ];
	for ( const metabox of newMetaboxes ) {
		const existing = mergedMetaboxes.findIndex(
			( box ) => box.id === metabox.id
		);
		if ( existing !== -1 ) {
			mergedMetaboxes[ existing ] = {
				...mergedMetaboxes[ existing ],
				...metabox,
			};
		} else {
			mergedMetaboxes.push( metabox );
		}
	}
	return mergedMetaboxes;
}

/**
 * Reducer keeping track of the meta boxes per location.
 *
 * @param state  Previous state.
 * @param action Action Object.
 *
 * @return Updated state.
 */
export function metaBoxLocations(
	state: MetaBoxesPerLocation = {},
	action: EditPostAction
) {
	switch ( action.type ) {
		case 'SET_META_BOXES_PER_LOCATIONS': {
			const newState = { ...state };
			for ( const [ location, metaboxes ] of Object.entries(
				action.metaBoxesPerLocation as MetaBoxesPerLocation
			) ) {
				newState[ location ] = mergeMetaboxes(
					newState[ location ],
					metaboxes
				);
			}
			return newState;
		}
	}

	return state;
}

/**
 * Reducer tracking whether meta boxes are initialized.
 *
 * @param state
 * @param action
 *
 * @return Updated state.
 */
function metaBoxesInitialized( state = false, action: EditPostAction ) {
	switch ( action.type ) {
		case 'META_BOXES_INITIALIZED':
			return true;
	}
	return state;
}

const metaBoxes = combineReducers( {
	isSaving: isSavingMetaBoxes,
	locations: metaBoxLocations,
	initialized: metaBoxesInitialized,
} );

export default combineReducers( {
	metaBoxes,
} );
