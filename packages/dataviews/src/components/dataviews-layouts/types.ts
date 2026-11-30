import type { ComponentType } from 'react';
import type { IconType } from '@wordpress/components';

/**
 * A layout that DataViews or DataViewsPicker can render items with.
 *
 * Each layout lives in its own module, so that an app that passes only some
 * layouts to `DataViewsCore` or `DataViewsPickerCore` doesn't load the code and
 * styles of the others.
 */
export interface DataViewsLayoutDefinition {
	/** The view type this layout renders, such as `table` or `pickerGrid`. */
	type: string;
	/** Name of the layout shown in the layout switcher. */
	label: string;
	/** Component that renders the items. */
	component: ComponentType< any >;
	/** Icon of the layout in the layout switcher. */
	icon: IconType;
	/** Extra options shown in the view config dropdown for this layout. */
	viewConfigOptions?: ComponentType;
	/** Whether the layout is meant for DataViewsPicker. */
	isPicker?: boolean;
}
