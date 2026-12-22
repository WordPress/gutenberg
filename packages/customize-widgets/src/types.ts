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
	(): Value;
	( value: Value ): void;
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
 * A jQuery collection, limited to the methods used here.
 */
export interface JQueryCollection extends ArrayLike< HTMLElement > {
	addClass: ( className: string | string[] ) => JQueryCollection;
	removeClass: ( className: string ) => JQueryCollection;
	closest: ( selector: string ) => JQueryCollection;
	one: ( events: string, handler: () => void ) => JQueryCollection;
}

/**
 * The options of `expand()` and `collapse()` of a Customizer section, which
 * `onChangeExpanded()` receives as its arguments.
 */
export interface ExpandArgs {
	unchanged?: boolean;
	manualTransition?: boolean;
	allowMultiple?: boolean;
	completeCallback?: () => void;
}

/**
 * The options that a Customizer section is created with.
 */
export interface CustomizeSectionOptions {
	title?: string;
	customizeAction?: string;
}

/**
 * A section of the Customizer (`wp.customize.Section`), limited to the
 * members used here.
 */
export declare class CustomizeSection {
	constructor( id: string, options: CustomizeSectionOptions );
	id: string;
	params: {
		title: string;
		type: string;
	};
	contentContainer: JQueryCollection;
	expanded: {
		(): boolean;
		bind: ( callback: () => void ) => void;
	};
	active: {
		callbacks: {
			fireWith: ( context: unknown, args: [ boolean, boolean ] ) => void;
		};
	};
	controls(): CustomizeControl[];
	expand( options?: ExpandArgs ): void;
	collapse( options?: ExpandArgs ): void;
	onChangeExpanded( expanded: boolean, args: ExpandArgs ): void;
	isContextuallyActive(): boolean;
	ready(): void;
}

/**
 * A control of the Customizer (`wp.customize.Control`), limited to the
 * members used here.
 */
export declare class CustomizeControl {
	constructor( id: string, options: unknown );
	id: string;
	params: {
		label: string;
		description: string;
	};
	container: JQueryCollection;
	setting: CustomizeSetting< string[] >;
	section(): string;
	ready(): void;
	onChangeSectionExpanded?( expanded: boolean, args: ExpandArgs ): void;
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
	Section: typeof CustomizeSection;
	OuterSection: typeof CustomizeSection;
	Control: typeof CustomizeControl;
	section: {
		( id: string ): CustomizeSection;
		add: ( section: CustomizeSection ) => void;
		each: ( callback: ( section: CustomizeSection ) => void ) => void;
	};
	sectionConstructor: Record< string, typeof CustomizeSection >;
	control: {
		each: ( callback: ( control: CustomizeControl ) => void ) => void;
	};
	controlConstructor: Record< string, typeof CustomizeControl >;
	Widgets: {
		availableWidgets: {
			findWhere: ( attributes: {
				id_base?: string;
			} ) => WidgetModel | undefined;
		};
		data: {
			availableWidgets: Array< { id_base: string; is_wide?: boolean } >;
			selectiveRefreshableWidgets: Record< string, boolean >;
		};
	};
}

/**
 * The `wp` global of the Customizer window, limited to the API used here.
 */
export type CustomizeWindow = typeof window & {
	wp: {
		customize: CustomizeAPI;
	};
};

/**
 * The Customizer control of a sidebar, as far as the components use it.
 */
export interface SidebarControl {
	id: string;
	params: CustomizeControl[ 'params' ];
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
