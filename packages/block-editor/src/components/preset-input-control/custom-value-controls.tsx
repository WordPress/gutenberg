import { __experimentalUnitControl as UnitControl } from '@wordpress/components';
import { Tooltip } from '@wordpress/ui';
import type { CustomValueControlsProps } from './types';

/**
 * CustomValueControls component for handling custom value input.
 *
 * Renders a UnitControl for custom value input mode.
 * Handles conditional tooltip wrapping and drag event coordination.
 *
 * @param props
 * @param props.allowNegativeOnDrag Whether to allow negative values during drag operations.
 * @param props.ariaLabel           Accessible label for the control.
 * @param props.allPlaceholder      Placeholder text (e.g., "Mixed").
 * @param props.minValue            Minimum allowed value.
 * @param props.parsedQuantity      The numeric part of the current value.
 * @param props.computedUnit        The unit part of the current value.
 * @param props.units               Array of available unit objects.
 * @param props.isMixed             Whether the current value is mixed.
 * @param props.showTooltip         Whether to wrap UnitControl in a tooltip.
 * @param props.value               Current value for drag event checks.
 * @param props.minimumCustomValue  Minimum custom value for drag end reset.
 * @param props.onCustomValueChange Callback when UnitControl value changes.
 * @param props.onUnitChange        Callback when unit changes.
 * @param props.onMouseOut          Mouse out event handler.
 * @param props.onMouseOver         Mouse over event handler.
 * @param props.setMinValue         Function to set minimum value state.
 *
 * @return The CustomValueControls component.
 */
export default function CustomValueControls( {
	allowNegativeOnDrag,
	ariaLabel,
	allPlaceholder,
	minValue,
	parsedQuantity,
	computedUnit,
	units,
	isMixed,
	showTooltip,
	value,
	minimumCustomValue,
	onCustomValueChange,
	onUnitChange,
	onMouseOut,
	onMouseOver,
	setMinValue,
}: CustomValueControlsProps ) {
	const unitControl = (
		<UnitControl
			className="preset-input-control__unit-control"
			disableUnits={ isMixed }
			hideLabelFromVision
			label={ ariaLabel }
			min={ minValue }
			onChange={ onCustomValueChange }
			onUnitChange={ onUnitChange }
			onBlur={ onMouseOut }
			onFocus={ onMouseOver }
			onMouseOut={ onMouseOut }
			onMouseOver={ onMouseOver }
			units={ units }
			value={ [ parsedQuantity, computedUnit ].join( '' ) }
			// A `null` placeholder renders none.
			placeholder={ allPlaceholder as string | undefined }
			onDragStart={ () => {
				if ( allowNegativeOnDrag && value?.charAt( 0 ) === '-' ) {
					setMinValue( 0 );
				}
			} }
			onDrag={ () => {
				if ( allowNegativeOnDrag && value?.charAt( 0 ) === '-' ) {
					setMinValue( 0 );
				}
			} }
			onDragEnd={ () => {
				if ( allowNegativeOnDrag ) {
					setMinValue( minimumCustomValue );
				}
			} }
		/>
	);

	return showTooltip ? (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<div className="preset-input-control__tooltip-wrapper">
						{ unitControl }
					</div>
				}
			/>
			<Tooltip.Popup>{ ariaLabel }</Tooltip.Popup>
		</Tooltip.Root>
	) : (
		unitControl
	);
}
