import { useContext, useState } from '@wordpress/element';
import { Checkbox, Tooltip } from '@wordpress/ui';
import { __, sprintf } from '@wordpress/i18n';
import DataViewsContext from '../dataviews-context';
import type { SetSelection } from '../../types/private';
import type { NormalizedField } from '../../types';

// This class is also used elsewhere to detect the selection checkbox.
export const SELECTION_CHECKBOX_CLASS = 'dataviews-selection-checkbox';

interface DataViewsSelectionCheckboxProps< Item > {
	selection: string[];
	onChangeSelection: SetSelection;
	item: Item;
	getItemId: ( item: Item ) => string;
	titleField?: NormalizedField< Item >;
	disabled: boolean;
	tabIndex?: number;
}

export default function DataViewsSelectionCheckbox< Item >( {
	selection,
	onChangeSelection,
	item,
	getItemId,
	titleField,
	disabled,
	...extraProps
}: DataViewsSelectionCheckboxProps< Item > ) {
	const { getSelectionDisabledReason } = useContext( DataViewsContext );
	const [ isTooltipOpen, setIsTooltipOpen ] = useState( false );
	const id = getItemId( item );
	const isInSelectionArray = selection.includes( id );
	const checked = ! disabled && isInSelectionArray;
	const disabledReason = disabled
		? getSelectionDisabledReason?.( item )
		: undefined;

	// Name the action as well as the item, as the list tables do.
	const selectionLabel = sprintf(
		/* translators: %s: The title of the item. */
		__( 'Select %s' ),
		titleField?.getValue?.( { item } ) || __( '(no title)' )
	);

	const checkbox = (
		<Checkbox
			className={ SELECTION_CHECKBOX_CLASS }
			aria-label={ selectionLabel }
			disabled={ disabled }
			checked={ checked }
			onCheckedChange={ () => {
				// Toggle in/out of selection array
				onChangeSelection(
					isInSelectionArray
						? selection.filter( ( itemId ) => id !== itemId )
						: [ ...selection, id ]
				);
			} }
			{ ...extraProps }
		/>
	);

	if ( ! disabledReason ) {
		return checkbox;
	}

	// A disabled input can't take focus or hover, so a focusable wrapper
	// carries the tooltip for mouse, keyboard and touch users.
	return (
		<Tooltip.Root open={ isTooltipOpen } onOpenChange={ setIsTooltipOpen }>
			<Tooltip.Trigger
				closeOnClick={ false }
				render={
					// Keyboard users open the tooltip by focusing the wrapper, so
					// the click handler only adds the pointer and touch path.
					// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
					<span
						tabIndex={ 0 }
						className="dataviews-selection-checkbox__tooltip-trigger"
						onClick={ () => setIsTooltipOpen( true ) }
					/>
				}
			>
				{ checkbox }
			</Tooltip.Trigger>
			<Tooltip.Popup
				positioner={ <Tooltip.Positioner side="top" align="start" /> }
			>
				{ disabledReason }
			</Tooltip.Popup>
		</Tooltip.Root>
	);
}
