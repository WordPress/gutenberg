import { Combobox as _Combobox } from '@base-ui/react/combobox';
import type { ComboboxRootProps } from './types';
import { DirectionProvider } from '../../../utils/direction-provider';
import { useCloseOnFrameFocus } from '../../../utils/use-close-on-frame-focus';

/**
 * Low-level primitive for a combobox that has an associated selection state.
 *
 * See `SearchableSelectControl` and `SearchableChipSelectControl` for standard
 * implementations of a single and multiple selection combobox.
 */
export function Root<
	Value,
	Multiple extends boolean | undefined = false,
	Item = Value,
>( props: ComboboxRootProps< Value, Multiple, Item > ) {
	const frameFocusProps = useCloseOnFrameFocus<
		_Combobox.Root.Actions,
		_Combobox.Root.OpenChangeEventDetails
	>( props );

	return (
		<DirectionProvider>
			<_Combobox.Root { ...props } { ...frameFocusProps } />
		</DirectionProvider>
	);
}
