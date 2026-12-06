import type { EditWidgetsState } from './types';

export function getListViewToggleRef( state: EditWidgetsState ) {
	return state.listViewToggleRef;
}

export function getInserterSidebarToggleRef( state: EditWidgetsState ) {
	return state.inserterSidebarToggleRef;
}
