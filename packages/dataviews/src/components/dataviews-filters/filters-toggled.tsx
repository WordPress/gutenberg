import { memo, useContext } from '@wordpress/element';
import DataViewsContext from '../dataviews-context';
import Filters from './filters';

function FiltersToggled( props: { className?: string } ) {
	const { isShowingFilter } = useContext( DataViewsContext );
	if ( ! isShowingFilter ) {
		return null;
	}
	return <Filters { ...props } />;
}

// Memoized so that it only re-renders when the context does, and not whenever
// the component that renders `DataViews` does.
export default memo( FiltersToggled );
