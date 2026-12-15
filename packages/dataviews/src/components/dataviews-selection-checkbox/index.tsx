import { useContext, useId, useState } from '@wordpress/element';
import { Checkbox, Tooltip, VisuallyHidden } from '@wordpress/ui';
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
	const descriptionId = useId();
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
			aria-describedby={ disabledReason ? descriptionId : undefined }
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

	// The disabled checkbox is removed from the Tab order, so a focusable
	// wrapper carries the tooltip for keyboard, mouse and touch users. The
	// tooltip is visual only, so the reason is also given to assistive
	// technology as an accessible description of the wrapper and checkbox.
	return (
		<>
			<Tooltip.Root
				open={ isTooltipOpen }
				onOpenChange={ setIsTooltipOpen }
			>
				<Tooltip.Trigger
					closeOnClick={ false }
					render={
						// Keyboard users open the tooltip by focusing the wrapper, so
						// the click handler only adds the pointer and touch path.
						// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
						<span
							tabIndex={ 0 }
							className="dataviews-selection-checkbox__tooltip-trigger"
							aria-describedby={ descriptionId }
							onClick={ () => setIsTooltipOpen( true ) }
						/>
					}
				>
					{ checkbox }
				</Tooltip.Trigger>
				<Tooltip.Popup
					positioner={
						<Tooltip.Positioner side="top" align="start" />
					}
				>
					{ disabledReason }
				</Tooltip.Popup>
			</Tooltip.Root>
			<VisuallyHidden id={ descriptionId }>
				{ disabledReason }
			</VisuallyHidden>
		</>
	);
}
