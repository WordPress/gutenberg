import tableLayout from './table/layout';
import gridLayout from './grid/layout';
import listLayout from './list/layout';
import activityLayout from './activity/layout';
import pickerGridLayout from './picker-grid/layout';
import pickerTableLayout from './picker-table/layout';
import pickerActivityLayout from './picker-activity/layout';
import type { DataViewsLayoutDefinition } from './types';

export type { DataViewsLayoutDefinition } from './types';
export {
	tableLayout,
	gridLayout,
	listLayout,
	activityLayout,
	pickerGridLayout,
	pickerTableLayout,
	pickerActivityLayout,
};

/**
 * The layouts `DataViews` renders with.
 */
export const DATAVIEWS_LAYOUTS: DataViewsLayoutDefinition[] = [
	tableLayout,
	gridLayout,
	listLayout,
	activityLayout,
];

/**
 * The layouts `DataViewsPicker` renders with.
 */
export const DATAVIEWS_PICKER_LAYOUTS: DataViewsLayoutDefinition[] = [
	pickerGridLayout,
	pickerTableLayout,
	pickerActivityLayout,
];

/**
 * All layouts. Importing this loads the code and styles of every layout; to
 * load only some, pass the layouts you need to `DataViewsCore` or
 * `DataViewsPickerCore` instead.
 */
export const VIEW_LAYOUTS: DataViewsLayoutDefinition[] = [
	...DATAVIEWS_LAYOUTS,
	...DATAVIEWS_PICKER_LAYOUTS,
];
