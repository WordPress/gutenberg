import type { ReduxStoreConfig, StoreDescriptor } from '@wordpress/data';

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
 * The part of the `core/interface` store that this store reads. The store
 * reaches this package through the private APIs of `@wordpress/editor`, which
 * are not typed.
 */
export type InterfaceStore = StoreDescriptor<
	ReduxStoreConfig<
		unknown,
		Record< string, never >,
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
