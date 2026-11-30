import { DATAVIEWS_PICKER_LAYOUTS } from '../components/dataviews-layouts';
import DataViewsPickerCore from './core';
import type { DataViewsPickerProps, DataViewsPickerCoreProps } from './core';

function DataViewsPicker< Item >( props: DataViewsPickerProps< Item > ) {
	const coreProps = {
		...props,
		layouts: DATAVIEWS_PICKER_LAYOUTS,
	} as DataViewsPickerCoreProps< any >;
	return <DataViewsPickerCore { ...coreProps } />;
}

/**
 * `DataViewsPicker` renders a dataset allowing users to select one or multiple
 * items. It shares the layouts, search, and filtering of `DataViews` but is
 * geared toward choosing items rather than managing them.
 *
 * It loads every picker layout. To load only some, use `DataViewsPickerCore`
 * and pass the layouts you need.
 */
// Share the sub components of DataViewsPickerCore.
export default Object.assign(
	DataViewsPicker,
	DataViewsPickerCore
) as typeof DataViewsPicker &
	Omit< typeof DataViewsPickerCore, keyof typeof Function.prototype >;
