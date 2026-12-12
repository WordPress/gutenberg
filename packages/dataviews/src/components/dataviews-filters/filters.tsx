import clsx from 'clsx';
import { memo, useContext, useRef } from '@wordpress/element';
import { Stack } from '@wordpress/ui';
import Filter from './filter';
import { default as AddFilter } from './add-filter';
import ResetFilters from './reset-filters';
import useFilters from './use-filters';
import DataViewsContext from '../dataviews-context';

function Filters( {
	className,
	showReset = true,
}: {
	className?: string;
	/**
	 * Whether the row ends with the "Reset" button, which clears the search
	 * and every filter. A composition whose filters are all primary can leave
	 * it out: each chip resets its own value.
	 *
	 * @default true
	 */
	showReset?: boolean;
} ) {
	const { fields, view, onChangeView, openedFilter, setOpenedFilter } =
		useContext( DataViewsContext );
	const addFilterRef = useRef< HTMLButtonElement >( null );
	const filters = useFilters( fields, view );
	const addFilter = (
		<AddFilter
			key="add-filter"
			filters={ filters }
			view={ view }
			onChangeView={ onChangeView }
			ref={ addFilterRef }
			setOpenedFilter={ setOpenedFilter }
		/>
	);
	const visibleFilters = filters.filter( ( filter ) => filter.isVisible );
	if ( visibleFilters.length === 0 ) {
		return null;
	}
	const filterComponents = [
		...visibleFilters.map( ( filter ) => {
			return (
				<Filter
					key={ filter.field }
					filter={ filter }
					view={ view }
					fields={ fields }
					onChangeView={ onChangeView }
					addFilterRef={ addFilterRef }
					openedFilter={ openedFilter }
				/>
			);
		} ),
		addFilter,
	];

	if ( showReset ) {
		filterComponents.push(
			<ResetFilters
				key="reset-filters"
				filters={ filters }
				view={ view }
				onChangeView={ onChangeView }
			/>
		);
	}

	return (
		<Stack
			direction="row"
			justify="flex-start"
			gap="sm"
			wrap="wrap"
			className={ clsx( 'dataviews-filters__summary', className ) }
		>
			{ filterComponents }
		</Stack>
	);
}

export default memo( Filters );
