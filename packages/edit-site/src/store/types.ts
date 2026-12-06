/**
 * A route registered in the site editor.
 */
export interface Route {
	name: string;
	path: string;
	areas: Record< string, unknown >;
	widths?: Record< string, unknown >;
}

export interface EditedPost {
	postType?: string;
	id?: string;
	context?: Record< string, unknown >;
}

export interface EditSiteState {
	settings: Record< string, unknown >;
	editedPost: EditedPost;
	saveViewPanel: boolean;
	routes: Route[];
}

export type EditSiteAction =
	| { type: 'UPDATE_SETTINGS'; settings: Record< string, unknown > }
	| {
			type: 'SET_EDITED_POST';
			postType: string;
			id: string;
			context?: Record< string, unknown >;
	  }
	| { type: 'SET_EDITED_POST_CONTEXT'; context: Record< string, unknown > }
	| { type: 'SET_IS_SAVE_VIEW_OPENED'; isOpen: boolean }
	| { type: 'REGISTER_ROUTE'; route: Route }
	| { type: 'UNREGISTER_ROUTE'; name: string };
