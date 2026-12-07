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
