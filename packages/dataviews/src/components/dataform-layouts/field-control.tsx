import { memo, useMemo } from '@wordpress/element';
import type { DataFormControlProps, NormalizedField } from '../../types';
import { isBuiltInControl } from '../dataform-controls';

type FieldControlProps< Item > = Omit<
	DataFormControlProps< Item >,
	'field' | 'config'
> & {
	field: NormalizedField< Item >;
	/**
	 * Returns the item as it is when called. Unlike `data`, which is the item
	 * as it was the last time the control rendered.
	 */
	getData: () => Item;
};

function UnmemoizedFieldControl< Item >( {
	field,
	getData,
	...props
}: FieldControlProps< Item > ) {
	const isBuiltIn = isBuiltInControl( field.Edit );
	// A built-in control is not re-rendered when another field changes, so
	// the item it holds can be out of date by the time it reports a change.
	// A `setValue` that derives the edits from the item (to update one key of
	// an object, for instance) would then discard the changes made to the
	// item in the meantime, so it is given the item as it is at that time.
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

/**
 * Whether the control would render the same with both sets of props.
 *
 * The item changes with every edit, so comparing it by identity would
 * re-render every control of the form on every keystroke. A built-in control
 * only depends on the item for its value and for whether it is disabled, so
 * it is enough to compare those. Nothing is known about what a control
 * provided by the consumer reads from the item (it could depend on the value
 * of another field), so it renders again whenever the item changes.
 *
 * @param prev The props of the last render.
 * @param next The props of the next render.
 * @return Whether the control can skip rendering.
 */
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

/**
 * Renders the edit control of a field.
 *
 * It only re-renders when something the control depends on changes, and not
 * every time the item does. See `areFieldControlPropsEqual`.
 */
const FieldControl = memo(
	UnmemoizedFieldControl,
	areFieldControlPropsEqual
) as typeof UnmemoizedFieldControl;

export default FieldControl;
