import type { ComponentProps } from 'react';
import type { __unstableEditorStyles as EditorStyles } from '@wordpress/block-editor';
import type SidebarAdapter from './components/sidebar-block-editor/sidebar-adapter';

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
 * A widget that is set on a sidebar: a widget of the sidebar, or one that
 * `blockToWidget` built, which only has the fields its block provides.
 */
export type SidebarWidgetUpdate = Partial< SidebarWidget > & {
	widgetClass?: string;
};

/**
 * A setting of the Customizer.
 */
export interface CustomizeSetting< Value > {
	id: string;
	get: () => Value;
	set: ( value: Value ) => void;
	bind: ( callback: () => void ) => void;
	previewer: unknown;
}

/**
 * The model of a widget type in `wp.customize.Widgets.availableWidgets`.
 */
export interface WidgetModel {
	get: < Key extends keyof WidgetModelAttributes >(
		key: Key
	) => WidgetModelAttributes[ Key ];
	set: < Key extends keyof WidgetModelAttributes >(
		key: Key,
		value: WidgetModelAttributes[ Key ]
	) => void;
}

export interface WidgetModelAttributes {
	id_base: string;
	is_multi: boolean;
	multi_number: number;
}

/**
 * The Customizer API (`wp.customize`), as far as this package uses it.
 */
export interface CustomizeAPI {
	( settingId: string ): CustomizeSetting< WidgetInstance > | undefined;
	bind: (
		id: string,
		callback: ( setting: CustomizeSetting< unknown > ) => void
	) => void;
	create: (
		id: string,
		settingId: string,
		value: string,
		args: { transport: string; previewer: unknown }
	) => CustomizeSetting< WidgetInstance >;
	remove: ( id: string ) => void;
	previewer: {
		save: () => void;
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
	Widgets: {
		availableWidgets: {
			findWhere: ( attributes: {
				id_base?: string;
			} ) => WidgetModel | undefined;
		};
		data: {
			selectiveRefreshableWidgets: Record< string, boolean >;
		};
	};
}

/**
 * The `wp` global of the Customizer window, limited to the API used here.
 */
export interface CustomizeWindow {
	wp: {
		customize: CustomizeAPI;
	};
}

/**
 * The Customizer control of a sidebar, as far as the components use it.
 */
export interface SidebarControl {
	id: string;
	/**
	 * The jQuery collection with the element of the control.
	 */
	container: ArrayLike< HTMLElement >;
	/**
	 * The setting of the sidebar, which holds the IDs of its widgets.
	 */
	setting: CustomizeSetting< string[] >;
	/**
	 * The Customizer section of the sidebar.
	 */
	sectionInstance: {
		expand: ( options: { completeCallback: () => void } ) => void;
	};
	sidebarAdapter: SidebarAdapter;
	inserter: InserterOuterSection;
	inspector: InspectorSection;
	/**
	 * Subscribes to the section of the sidebar being expanded or collapsed.
	 */
	subscribe: ( callback: ( expanded: boolean ) => void ) => () => void;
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

/**
 * The Customizer section that holds the block inspector of a sidebar, as far
 * as the components use it.
 */
export interface InspectorSection {
	/**
	 * The jQuery collection with the content element of the section.
	 */
	contentContainer: ArrayLike< HTMLElement >;
	expanded: () => boolean;
	open: ( options: { returnFocusWhenClose: HTMLElement | null } ) => void;
}

/**
 * The block editor settings that the widgets editor is initialized with. The
 * whole object is passed on to the block editor, so only the settings that
 * this package reads are listed.
 */
export interface CustomizeWidgetsSettings {
	allowedMimeTypes?: Record< string, string > | null;
	defaultEditorStyles?: ComponentProps< typeof EditorStyles >[ 'styles' ];
	[ key: string ]: unknown;
}
