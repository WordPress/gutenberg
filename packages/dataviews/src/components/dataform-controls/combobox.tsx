import { Spinner as WCSpinner } from '@wordpress/components';
import { useCallback } from '@wordpress/element';
import type { DataFormControlProps } from '../../types';
import useElements from '../../hooks/use-elements';
import {
	ValidatedComboboxControl,
	ValidatedSelectControl,
} from '../validated-form-controls';
import getCustomValidity from './utils/get-custom-validity';

export default function Combobox< Item >( {
	data,
	field,
	onChange,
	hideLabelFromVision,
	markWhenOptional,
	validity,
}: DataFormControlProps< Item > ) {
	const { label, description, placeholder, getValue, setValue, isValid } =
		field;
	const value = getValue( { item: data } ) ?? '';

	const onChangeControl = useCallback(
		( newValue: string | null ) =>
			onChange( setValue( { item: data, value: newValue ?? '' } ) ),
		[ data, onChange, setValue ]
	);

	const { elements, isLoading } = useElements( {
		elements: field.elements,
		getElements: field.getElements,
	} );

	if ( isLoading ) {
		return <WCSpinner />;
	}

	// ComboboxControl can't be disabled, so use a disabled select instead.
	if ( field.isDisabled( { item: data, field } ) ) {
		// Add an empty option when no element matches the value, so the select
		// doesn't show the first element as selected, and still renders when
		// the field has no elements.
		const hasMatch = elements.some(
			( element ) => element.value === value
		);
		return (
			<ValidatedSelectControl
				required={ !! field.isValid?.required }
				markWhenOptional={ markWhenOptional }
				customValidity={ getCustomValidity( isValid, validity ) }
				label={ label }
				value={ value }
				help={ description }
				options={
					hasMatch
						? elements
						: [ { value: '', label: '' }, ...elements ]
				}
				// The select is disabled, so it never changes the value.
				onChange={ () => {} }
				hideLabelFromVision={ hideLabelFromVision }
				disabled
			/>
		);
	}

	return (
		<ValidatedComboboxControl
			required={ !! field.isValid?.required }
			customValidity={ getCustomValidity( isValid, validity ) }
			label={ label }
			value={ value }
			help={ description }
			placeholder={ placeholder }
			options={ elements }
			onChange={ onChangeControl }
			hideLabelFromVision={ hideLabelFromVision }
			allowReset
			expandOnFocus
		/>
	);
}
