import { combineReducers } from '@wordpress/data';
import type { Field } from '@wordpress/dataviews';
import type { MediaEditorModalUpdate } from './actions';

type OnUpdateCallback = ( updated: MediaEditorModalUpdate ) => void;
type OnUndoCallback = () => void;
type OnCloseCallback = () => void;

export interface ModalState {
	isOpen: boolean;
	id: number | null;
	defaultPanel: string | null;
	onUpdate: OnUpdateCallback | null;
	onUndo: OnUndoCallback | null;
	onClose: OnCloseCallback | null;
}

export type FieldsState = Record< string, Record< string, Field< any >[] > >;

export interface State {
	modal: ModalState;
	fields: FieldsState;
}

export const DEFAULT_MODAL_STATE: ModalState = {
	isOpen: false,
	id: null,
	defaultPanel: null,
	onUpdate: null,
	onUndo: null,
	onClose: null,
};

type OpenAction = {
	type: 'OPEN_MEDIA_EDITOR_MODAL';
	id: number;
	defaultPanel?: string | null;
	onUpdate: OnUpdateCallback | null;
	onUndo: OnUndoCallback | null;
	onClose: OnCloseCallback | null;
};

type ModalAction = OpenAction | { type: 'CLOSE_MEDIA_EDITOR_MODAL' };

export function modal(
	state: ModalState = DEFAULT_MODAL_STATE,
	action: ModalAction | { type: string }
): ModalState {
	switch ( action.type ) {
		case 'OPEN_MEDIA_EDITOR_MODAL': {
			const { id, defaultPanel, onUpdate, onUndo, onClose } =
				action as OpenAction;
			return {
				isOpen: true,
				id,
				defaultPanel: defaultPanel ?? null,
				onUpdate,
				onUndo,
				onClose,
			};
		}
		case 'CLOSE_MEDIA_EDITOR_MODAL':
			return DEFAULT_MODAL_STATE;
	}
	return state;
}

type FieldsAction = ReturnType<
	typeof import( './actions' ).receiveEntityFields
>;

/*
 * The fields of each entity, keyed by kind, then name, as the
 * `getEntityFields` resolver receives them from the server. Kept apart from
 * the modal state so that closing the modal does not drop them.
 */
export function fields(
	state: FieldsState = {},
	action: FieldsAction | { type: string }
): FieldsState {
	switch ( action.type ) {
		case 'RECEIVE_ENTITY_FIELDS': {
			const { kind, name, fields: entityFields } = action as FieldsAction;
			return {
				...state,
				[ kind ]: {
					...state[ kind ],
					[ name ]: entityFields,
				},
			};
		}
	}
	return state;
}

export default combineReducers( { modal, fields } );
