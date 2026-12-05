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
	| { type: 'META_BOXES_INITIALIZED' }
	| {
			type: string;
			[ key: string ]: unknown;
	  };
