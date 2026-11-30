import { useContext } from '@wordpress/element';
import { inertValue } from '@wordpress/react-inert-value';
import { Stack } from '@wordpress/ui';
import DataViewsContext from '../dataviews-context';
import DataViewsPagination, {
	hasPaginationControls,
} from '../dataviews-pagination';
import { useSomeItemHasAPossibleBulkAction } from '../dataviews-bulk-actions';
import { LAYOUT_GRID, LAYOUT_TABLE } from '../../constants';
import { useDelayedLoading } from '../../hooks/use-delayed-loading';
import DataViewsItemCount from './item-count';
import { cx, registerStyles } from '../../utils/class-names';
import styles from './style.module.scss';

registerStyles( styles );

const EMPTY_ARRAY: [] = [];

export default function DataViewsFooter() {
	const {
		view,
		paginationInfo: { totalItems = 0, totalPages },
		data,
		actions = EMPTY_ARRAY,
		isLoading,
		hasInitiallyLoaded,
	} = useContext( DataViewsContext );

	const isRefreshing = !! isLoading && hasInitiallyLoaded && !! data?.length;

	const isDelayedRefreshing = useDelayedLoading( !! isRefreshing );

	const hasBulkActions =
		useSomeItemHasAPossibleBulkAction( actions, data ) &&
		[ LAYOUT_TABLE, LAYOUT_GRID ].includes( view.type );

	const hasPagination = hasPaginationControls( view, {
		totalItems,
		totalPages,
	} );

	if ( ! totalItems || ( ! hasBulkActions && ! hasPagination ) ) {
		return null;
	}

	return (
		<div
			className={ cx( 'dataviews-footer' ) }
			inert={ inertValue( isRefreshing ) }
		>
			<Stack
				direction="row"
				justify="end"
				align="center"
				className={ cx( 'dataviews-footer__content', {
					'is-refreshing': isDelayedRefreshing,
				} ) }
				gap="sm"
			>
				{ hasBulkActions && <DataViewsItemCount /> }
				<DataViewsPagination />
			</Stack>
		</div>
	);
}
