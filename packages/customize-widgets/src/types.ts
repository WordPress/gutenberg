/**
 * The instance of a widget, as the Customizer keeps it in the setting of the
 * widget.
 */
export interface WidgetInstance {
	encoded_serialized_instance?: string;
	instance_hash_key?: string;
	raw_instance?: { content?: string };
}

/**
 * A widget of a sidebar, as the sidebar adapter reads it from the Customizer.
 */
export interface SidebarWidget {
	/**
	 * The widget id.
	 */
	id: string;
	/**
	 * The id base of the widget.
	 */
	idBase: string;
	/**
	 * The number/index of the widget.
	 */
	number?: number;
	/**
	 * The instance of the widget.
	 */
	instance: WidgetInstance;
	/**
	 * Not set by the sidebar adapter. `blockToWidget` leaves it out of the
	 * widget it returns.
	 */
	form?: unknown;
	/**
	 * Not set by the sidebar adapter. `blockToWidget` leaves it out of the
	 * widget it returns.
	 */
	rendered?: unknown;
}

/**
 * The Customizer API (`wp.customize`), as far as this package uses it.
 */
export interface CustomizeAPI {
	previewer: {
		bind: ( id: string, callback: () => void ) => void;
		unbind: ( id: string, callback: () => void ) => void;
		preview: {
			bind: (
				id: string,
				callback: ( settingId: string ) => void
			) => void;
			unbind: (
				id: string,
				callback: ( settingId: string ) => void
			) => void;
		};
	};
}

/**
 * The Customizer control of a sidebar, as far as the components use it.
 */
export interface SidebarControl {
	/**
	 * The setting of the sidebar, which holds the IDs of its widgets.
	 */
	setting: {
		get: () => string[];
	};
	/**
	 * The Customizer section of the sidebar.
	 */
	sectionInstance: {
		expand: ( options: { completeCallback: () => void } ) => void;
	};
}

/**
 * The Customizer section that holds the inserter of a sidebar, as far as the
 * components use it.
 */
export interface InserterOuterSection {
	/**
	 * The jQuery collection with the content element of the section.
	 */
	contentContainer: ArrayLike< HTMLElement >;
	open: () => void;
	close: () => void;
}
