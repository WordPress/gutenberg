/**
 * The root client ID and index to insert at.
 */
export interface InsertionPoint {
	/**
	 * The root client ID to insert at.
	 */
	rootClientId?: string;
	/**
	 * The index to insert at.
	 */
	insertionIndex?: number;
}

export interface CustomizeWidgetsState {
	blockInserterPanel: boolean | InsertionPoint;
}

export interface CustomizeWidgetsAction {
	type: 'SET_IS_INSERTER_OPENED';
	value: boolean | InsertionPoint;
}
