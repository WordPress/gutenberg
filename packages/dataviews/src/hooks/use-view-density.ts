import { useContext } from '@wordpress/element';
import DataViewsContext from '../components/dataviews-context';

/**
 * Keep the layout fallback out of the editable view. Otherwise controls
 * that copy the view would turn it into a preference on unrelated edits.
 *
 * @return The density to display.
 */
export function useViewDensity() {
	const { view, defaultLayouts } = useContext( DataViewsContext );
	return view.density ?? defaultLayouts[ view.type ]?.density ?? 'balanced';
}

export function useDensityClassName() {
	const density = useViewDensity();
	return density === 'compact' || density === 'comfortable'
		? `has-${ density }-density`
		: undefined;
}
