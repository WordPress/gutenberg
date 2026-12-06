import type { Block } from '@wordpress/blocks';
import type { Widget } from '@wordpress/core-data';
import type { ThunkArgs } from '@wordpress/data';
import type { store } from '.';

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

/**
 * A reference to a toggle button, kept in the store for each editor.
 */
export interface ToggleRef {
	current: HTMLElement | null;
}

export interface EditWidgetsState {
	blockInserterPanel: boolean | InsertionPoint;
	inserterSidebarToggleRef: ToggleRef;
	listViewPanel: boolean;
	listViewToggleRef: ToggleRef;
	widgetAreasOpenState: Record< string, boolean >;
	widgetSavingLock: Record< string, boolean >;
}

export type EditWidgetsAction =
	| {
			type: 'SET_WIDGET_ID_FOR_CLIENT_ID';
			clientId: number;
			widgetId: number;
	  }
	| {
			type: 'SET_WIDGET_AREAS_OPEN_STATE';
			widgetAreasOpenState: Record< string, boolean >;
	  }
	| { type: 'SET_IS_WIDGET_AREA_OPEN'; clientId: string; isOpen: boolean }
	| { type: 'SET_IS_INSERTER_OPENED'; value: boolean | InsertionPoint }
	| { type: 'SET_IS_LIST_VIEW_OPENED'; isOpen: boolean }
	| { type: 'UNLOCK_WIDGET_SAVING'; lockName: string }
	| { type: 'LOCK_WIDGET_SAVING'; lockName: string };

/**
 * A widget entity record, as the widgets endpoint returns it with the
 * `about` link embedded.
 */
export type WidgetEntity = Widget & {
	_embedded: { about: Array< { is_multi?: boolean } > };
};

/**
 * The in-memory post that holds the blocks of a widget area.
 */
export interface StubPost {
	id: string;
	slug: string;
	status: string;
	type: string;
	blocks: Block[];
	meta: {
		widgetAreaId: string;
	};
}

export type EditWidgetsThunkArgs = ThunkArgs< typeof store >;
