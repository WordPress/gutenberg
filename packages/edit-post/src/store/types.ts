import type {
	DataRegistry,
	ReduxStoreConfig,
	StoreDescriptor,
} from '@wordpress/data';
import type * as selectors from './selectors';

/**
 * A meta box registered for a location.
 */
export interface MetaBox {
	id: string;
	title: string;
	__rtc_compatible?: boolean;
}

/**
 * Meta boxes keyed by the location they are registered in.
 */
export type MetaBoxesPerLocation = Record< string, MetaBox[] >;

export type EditPostAction =
	| { type: 'REQUEST_META_BOX_UPDATES' }
	| { type: 'META_BOX_UPDATES_SUCCESS' }
	| { type: 'META_BOX_UPDATES_FAILURE' }
	| {
			type: 'SET_META_BOXES_PER_LOCATIONS';
			metaBoxesPerLocation: MetaBoxesPerLocation;
	  }
	| { type: 'META_BOXES_INITIALIZED' };

export interface EditPostState {
	metaBoxes: {
		isSaving: boolean;
		locations: MetaBoxesPerLocation;
		initialized: boolean;
	};
}

/**
 * Panels in the format the post editor used before they moved to the
 * preferences store.
 */
export type LegacyPanels = Record<
	string,
	{ enabled?: boolean; opened?: boolean }
>;

/**
 * The part of the `core/interface` store that this store uses. The store
 * reaches this package through the private APIs of `@wordpress/editor`, which
 * are not typed.
 */
export type InterfaceStore = StoreDescriptor<
	ReduxStoreConfig<
		unknown,
		{
			enableComplementaryArea: ( scope: string, area: string ) => unknown;
			disableComplementaryArea: ( scope: string ) => unknown;
			openModal: ( name: string ) => unknown;
			closeModal: () => unknown;
			pinItem: ( scope: string, item: string ) => unknown;
			unpinItem: ( scope: string, item: string ) => unknown;
		},
		{
			getActiveComplementaryArea: (
				state: unknown,
				scope: string
			) => string | null | undefined;
			isModalActive: ( state: unknown, modalName: string ) => boolean;
			isItemPinned: (
				state: unknown,
				scope: string,
				item: string
			) => boolean;
		}
	>
>;

type CurriedSelectors< S > = {
	[ K in keyof S ]: S[ K ] extends (
		state: EditPostState,
		...args: infer A
	) => infer R
		? ( ...args: A ) => R
		: S[ K ] extends ( ...args: infer A ) => infer R
			? ( ...args: A ) => R
			: never;
};

export interface EditPostThunkArgs {
	select: CurriedSelectors< typeof selectors >;
	dispatch: ( ( action: EditPostAction ) => void ) &
		Record< string, ( ...args: unknown[] ) => unknown >;
	registry: DataRegistry;
}

declare global {
	interface Window {
		tinyMCE?: { triggerSave: () => void };
		postboxes: {
			page: string;
			add_postbox_toggles: ( page: string | null ) => void;
			updateOrderButtonsProperties?: () => void;
		};
		_wpMetaBoxUrl: string;
	}
}
