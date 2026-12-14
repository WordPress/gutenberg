import { memo, useMemo } from '@wordpress/element';
import type { DataFormControlProps, NormalizedField } from '../../types';
import { isBuiltInControl } from '../dataform-controls';

type FieldControlProps< Item > = Omit<
	DataFormControlProps< Item >,
	'field' | 'config'
> & {
	field: NormalizedField< Item >;
	// The current item. `data` can be stale in a control that skipped renders.
	getData: () => Item;
};

function UnmemoizedFieldControl< Item >( {
	field,
	getData,
	...props
}: FieldControlProps< Item > ) {
	const isBuiltIn = isBuiltInControl( field.Edit );
	// A built-in control can hold a stale item when it reports a change, so
	// its `setValue` is given the current one.
	const controlField = useMemo(
		() =>
			isBuiltIn
				? {
						...field,
						setValue: ( { value }: { item: Item; value: any } ) =>
							field.setValue( { item: getData(), value } ),
					}
				: field,
		[ field, getData, isBuiltIn ]
	);

	if ( ! field.Edit ) {
		return null;
	}

	return <field.Edit { ...props } field={ controlField } />;
}

// The item changes with every edit. A built-in control only depends on it for
// its value and disabled state. A custom `Edit` can read anything from it, so
// it re-renders whenever the item changes.
function areFieldControlPropsEqual< Item >(
	prev: FieldControlProps< Item >,
	next: FieldControlProps< Item >
) {
	if (
		prev.field !== next.field ||
		prev.onChange !== next.onChange ||
		prev.getData !== next.getData ||
		prev.validity !== next.validity ||
		prev.hideLabelFromVision !== next.hideLabelFromVision ||
		prev.markWhenOptional !== next.markWhenOptional
	) {
		return false;
	}

	if ( prev.data === next.data ) {
		return true;
	}

	const { field } = next;
	if ( ! isBuiltInControl( field.Edit ) ) {
		return false;
	}

	return (
		Object.is(
			field.getValue( { item: prev.data } ),
			field.getValue( { item: next.data } )
		) &&
		field.isDisabled( { item: prev.data, field } ) ===
			field.isDisabled( { item: next.data, field } )
	);
}

const FieldControl = memo(
	UnmemoizedFieldControl,
	areFieldControlPropsEqual
) as typeof UnmemoizedFieldControl;

export default FieldControl;
