import { useEffect, useMemo, useState } from '@wordpress/element';
import DataViews from '../index';
import { LAYOUT_LIST, LAYOUT_TABLE } from '../../constants';
import filterSortAndPaginate from '../../utils/filter-sort-and-paginate';
import type { View } from '../../types';

type Page = {
	id: string;
	title: string;
	order: number;
};

// A small dataset, like a hand-ordered list of pages or menu items.
const initialData: Page[] = [
	{ id: '1', title: 'Home', order: 0 },
	{ id: '2', title: 'About', order: 1 },
	{ id: '3', title: 'Services', order: 2 },
	{ id: '4', title: 'Portfolio', order: 3 },
	{ id: '5', title: 'Contact', order: 4 },
];

// The `order` field holds a user-defined sequence: sorting by it turns the
// view into an arrangement list.
const fields = [
	{
		id: 'title',
		label: 'Title',
		type: 'text' as const,
	},
	{
		id: 'order',
		label: 'Order',
		type: 'integer' as const,
		// Declares the field provides the users' own ordering.
		enableSorting: 'manual' as const,
	},
];

const ManualOrderComponent = ( {
	layout = LAYOUT_TABLE,
	initialSort = 'order',
}: {
	layout?: typeof LAYOUT_TABLE | typeof LAYOUT_LIST;
	/**
	 * The field the list is sorted by: `order` (manual) or `title`
	 * (algorithmic), to compare both experiences.
	 */
	initialSort?: 'order' | 'title';
} ) => {
	const [ data, setData ] = useState( initialData );
	const [ view, setView ] = useState< View >( {
		type: layout,
		search: '',
		page: 1,
		perPage: 20,
		layout: {},
		filters: [],
		fields: [ 'title', 'order' ],
		sort: { field: initialSort, direction: 'asc' },
	} );

	useEffect( () => {
		setView( ( currentView ) => ( {
			...currentView,
			type: layout,
			sort: {
				field: initialSort,
				direction: currentView.sort?.direction ?? 'asc',
			},
		} ) );
	}, [ layout, initialSort ] );

	const { data: shownData, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( data, view, fields );
	}, [ data, view ] );

	return (
		<DataViews
			data={ shownData }
			paginationInfo={ paginationInfo }
			fields={ fields }
			view={ view }
			onChangeView={ setView }
			getItemId={ ( item: Page ) => item.id }
			defaultLayouts={ {
				[ LAYOUT_TABLE ]: true,
				[ LAYOUT_LIST ]: true,
			} }
			onMoveItem={ ( { source, target, position } ) => {
				/* DataViews signals the move; updating the data is the
				 * consumer's responsibility. Items are identified by their
				 * id. Here the whole sequence is rewritten with fresh
				 * `order` values respecting the current sort direction, in
				 * the same way a consumer would update its server data:
				 * ascending order uses the rendered index, descending order
				 * its reverse. */
				setData( ( currentData ) => {
					const sorted = filterSortAndPaginate(
						currentData,
						view,
						fields
					).data;
					const sourceIndex = sorted.findIndex(
						( item ) => item.id === source.id
					);
					if ( sourceIndex < 0 ) {
						return currentData;
					}
					const next = [ ...sorted ];
					next.splice( sourceIndex, 1 );
					const insertIndex =
						next.findIndex( ( item ) => item.id === target.id ) +
						( position === 'before' ? 0 : 1 );
					next.splice( insertIndex, 0, sorted[ sourceIndex ] );
					const isDescending = view.sort?.direction === 'desc';
					return next.map( ( item, index ) => ( {
						...item,
						order: isDescending ? next.length - 1 - index : index,
					} ) );
				} );
			} }
		/>
	);
};

export default ManualOrderComponent;
