import { useMemo } from '@wordpress/element';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { RadioGroupControl } from '@wordpress/ui';
import type { PostWithStatus } from './types';

/*
 * The statuses that can't be picked. A post goes to the trash through the
 * "Move to trash" action, not by editing its status, yet the field keeps the
 * `trash` element so that filters and views can label a trashed post.
 */
const STATUSES_NOT_EDITABLE = [ 'trash' ];

export type StatusItem = {
	value: string;
	label: string;
	description?: string;
};

/*
 * The state both status controls share: the statuses that can be picked, the
 * current one, whether the user can change it, and the change handler, which
 * goes through the field's `setValue`.
 */
export function useStatusControl( {
	data,
	field,
	onChange,
}: DataFormControlProps< PostWithStatus > ) {
	const { elements, getValue, setValue } = field;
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
	return {
		items,
		value: getValue( { item: data } ),
		disabled: field.isDisabled( { item: data, field } ),
		onValueChange: ( newValue: string ) =>
			onChange( setValue( { item: data, value: newValue } ) ),
	};
}

/*
 * The status control: a radio group with the description of each status,
 * leaving out the statuses that can't be picked. The `status_compact` field
 * offers the same choice in a select, for narrow screens.
 */
export default function StatusEdit(
	props: DataFormControlProps< PostWithStatus >
) {
	const { field, hideLabelFromVision } = props;
	const { label, description } = field;
	const { items, value, disabled, onValueChange } = useStatusControl( props );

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
