import type {
	DataRegistry,
	ReduxStoreConfig,
	StoreDescriptor,
} from '@wordpress/data';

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
	| { type: 'UNREGISTER_ROUTE'; name: string }
	| { type: 'SET_HAS_PAGE_CONTENT_FOCUS'; hasPageContentFocus: boolean }
	| { type: 'NOTHING' };

/**
 * The actions of the `core/interface` store that this package uses. The store
 * arrives through the private APIs of `@wordpress/editor`, which are not typed.
 */
export type InterfaceStore = StoreDescriptor<
	ReduxStoreConfig<
		unknown,
		{
			enableComplementaryArea: ( scope: string, area: string ) => unknown;
			disableComplementaryArea: ( scope: string ) => unknown;
		},
		{}
	>
>;

export interface EditSiteThunkArgs {
	dispatch: ( action: EditSiteAction ) => void;
	registry: DataRegistry;
}
