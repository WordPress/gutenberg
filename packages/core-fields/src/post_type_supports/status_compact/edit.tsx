import type { DataFormControlProps } from '@wordpress/dataviews';
import { Icon, SelectControl, Stack } from '@wordpress/ui';
import { useStatusControl } from '../status/edit';
import type { StatusItem } from '../status/edit';
import { STATUS_ICONS } from '../status/icons';
import type { PostWithStatus } from '../status/types';

function StatusLabel( { item }: { item: StatusItem } ) {
	const icon = STATUS_ICONS[ item.value ];
	return (
		<Stack direction="row" align="center" gap="xs">
			{ icon && <Icon icon={ icon } size={ 16 } /> }
			<span>{ item.label }</span>
		</Stack>
	);
}

/*
 * The compact status control: a select with the icon of each status next to
 * its label and its description in the list, leaving out the statuses that
 * can't be picked.
 */
export default function StatusCompactEdit(
	props: DataFormControlProps< PostWithStatus >
) {
	const { field, hideLabelFromVision } = props;
	const { items, value, disabled, onValueChange } = useStatusControl( props );
	const selectedItem = items.find( ( item ) => item.value === value ) ?? null;

	return (
		<SelectControl
			label={ field.label }
			hideLabelFromVision={ hideLabelFromVision }
			items={ items }
			value={ selectedItem }
			onValueChange={ ( item ) => {
				if ( item?.value ) {
					onValueChange( item.value );
				}
			} }
			disabled={ disabled }
			// Without a value (a bulk edit), the default trigger shows the
			// placeholder.
			trigger={
				selectedItem ? (
					<SelectControl.Trigger>
						<StatusLabel item={ selectedItem } />
					</SelectControl.Trigger>
				) : undefined
			}
		>
			{ items.map( ( item ) => (
				<SelectControl.Item
					key={ item.value }
					value={ item }
					label={ item.label }
				>
					<SelectControl.ItemLabel>
						<StatusLabel item={ item } />
					</SelectControl.ItemLabel>
					{ item.description ? (
						<SelectControl.ItemDescription>
							{ item.description }
						</SelectControl.ItemDescription>
					) : null }
				</SelectControl.Item>
			) ) }
		</SelectControl>
	);
}
