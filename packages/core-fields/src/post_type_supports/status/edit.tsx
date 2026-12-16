import { useMemo } from '@wordpress/element';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { Icon, RadioGroupControl, SelectControl, Stack } from '@wordpress/ui';
import { STATUS_ICONS } from './icons';
import type { PostWithStatus } from './types';

/*
 * The statuses that can't be picked. A post goes to the trash through the
 * "Move to trash" action, not by editing its status, yet the field keeps the
 * `trash` element so that filters and views can label a trashed post.
 */
const STATUSES_NOT_EDITABLE = [ 'trash' ];

type StatusItem = {
	value: string;
	label: string;
	description?: string;
};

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
 * The status control: a radio group with the description of each status, or,
 * when a screen asks for it with the `compact` setting of the control's
 * `config`, a select with the icon of each status next to its label and its
 * description in the list. Either leaves out the statuses that can't be
 * picked.
 */
export default function StatusEdit( {
	data,
	field,
	onChange,
	hideLabelFromVision,
	config,
}: DataFormControlProps< PostWithStatus > ) {
	const { label, description, elements, getValue, setValue } = field;
	const items: StatusItem[] = useMemo(
		() =>
			( elements ?? [] )
				.filter(
					( element ) =>
						! STATUSES_NOT_EDITABLE.includes(
							String( element.value )
						)
				)
				.map( ( element ) => ( {
					value: String( element.value ),
					label: element.label,
					description: element.description,
				} ) ),
		[ elements ]
	);
	const value = getValue( { item: data } );
	const disabled = field.isDisabled( { item: data, field } );
	const onValueChange = ( newValue: string ) =>
		onChange( setValue( { item: data, value: newValue } ) );

	if ( ! config?.compact ) {
		return (
			<RadioGroupControl
				label={ label }
				// The control describes itself with plain text only.
				description={
					typeof description === 'string' ? description : undefined
				}
				hideLabelFromVision={ hideLabelFromVision }
				items={ items }
				value={ value ?? '' }
				onValueChange={ onValueChange }
				disabled={ disabled }
			/>
		);
	}

	const selectedItem = items.find( ( item ) => item.value === value ) ?? null;

	return (
		<SelectControl
			label={ label }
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
