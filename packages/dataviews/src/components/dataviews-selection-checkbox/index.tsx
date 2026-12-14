import { Checkbox } from '@wordpress/ui';
import { __, sprintf } from '@wordpress/i18n';
import type { SetSelection } from '../../types/private';
import type { NormalizedField } from '../../types';

// This class is also used elsewhere to detect the selection checkbox.
export const SELECTION_CHECKBOX_CLASS = 'dataviews-selection-checkbox';

interface DataViewsSelectionCheckboxProps< Item > {
	id: string;
	isSelected: boolean;
	onChangeSelection: SetSelection;
	item: Item;
	titleField?: NormalizedField< Item >;
	disabled: boolean;
	tabIndex?: number;
}

export default function DataViewsSelectionCheckbox< Item >( {
	id,
	isSelected,
	onChangeSelection,
	item,
	titleField,
	disabled,
	...extraProps
}: DataViewsSelectionCheckboxProps< Item > ) {
	const checked = ! disabled && isSelected;

	// Name the action as well as the item, as the list tables do.
	const selectionLabel = sprintf(
		/* translators: %s: The title of the item. */
		__( 'Select %s' ),
		titleField?.getValue?.( { item } ) || __( '(no title)' )
	);

	return (
		<Checkbox
			className={ SELECTION_CHECKBOX_CLASS }
			aria-label={ selectionLabel }
			disabled={ disabled }
			checked={ checked }
			onCheckedChange={ () => {
				// Toggle in/out of the current selection. Reading it when the
				// change happens, rather than receiving it as a prop, means the
				// checkbox of an item only re-renders when that item is
				// selected or deselected.
				onChangeSelection( ( selection ) =>
					selection.includes( id )
						? selection.filter( ( itemId ) => id !== itemId )
						: [ ...selection, id ]
				);
			} }
			{ ...extraProps }
		/>
	);
}
