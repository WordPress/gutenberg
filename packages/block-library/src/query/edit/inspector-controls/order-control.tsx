import { SelectControl } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { addUnavailableItem } from '../../../utils/add-unavailable-item';
import { getMenuOrderOptions } from '../../utils';
import type { OrderControlProps } from '../../types';

function OrderControl( {
	order = 'desc',
	orderBy = 'date',
	orderByOptions,
	onChange,
}: OrderControlProps ) {
	const value = `${ orderBy }/${ order }`;
	const items = addUnavailableItem(
		orderByOptions,
		value,
		getMenuOrderOptions().find( ( item ) => item.value === value )?.label
	);
	return (
		<SelectControl
			label={ __( 'Order by' ) }
			value={ items.find( ( item ) => item.value === value ) ?? null }
			items={ items }
			onValueChange={ ( item ) => {
				if ( ! item || item.value === value ) {
					return;
				}
				const [ newOrderBy, newOrder ] = item.value!.split( '/' );
				onChange( { order: newOrder, orderBy: newOrderBy } );
			} }
		/>
	);
}

export default OrderControl;
