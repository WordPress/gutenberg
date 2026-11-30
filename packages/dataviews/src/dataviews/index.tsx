import { DATAVIEWS_LAYOUTS } from '../components/dataviews-layouts';
import type { DataViewsProps } from '../types';
import DataViewsCore from './core';
import type { DataViewsCoreProps } from './core';

function DataViews< Item >( props: DataViewsProps< Item > ) {
	const coreProps = {
		...props,
		layouts: DATAVIEWS_LAYOUTS,
	} as DataViewsCoreProps< any >;
	return <DataViewsCore { ...coreProps } />;
}

/**
 * `DataViews` renders a dataset using configurable layouts (table, grid, list)
 * with built-in search, filtering, sorting, pagination, and actions. Use it to
 * display and manage a collection of records.
 *
 * It loads every layout. To load only some, use `DataViewsCore` and pass the
 * layouts you need.
 */
// Share the sub components of DataViewsCore.
export default Object.assign( DataViews, DataViewsCore ) as typeof DataViews &
	Omit< typeof DataViewsCore, keyof typeof Function.prototype >;
