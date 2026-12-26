import { Combobox as _Combobox } from '@base-ui/react/combobox';
import type { ComboboxRootProps } from './types';
import { DirectionProvider } from '../../../utils/direction-provider';
import {
	FocusOutsideContext,
	useCloseOnFocusOutside,
} from '../../../utils/use-close-on-focus-outside';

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
	const { rootProps, focusOutsideProps } = useCloseOnFocusOutside<
		_Combobox.Root.Actions,
		_Combobox.Root.OpenChangeEventDetails
	>( props );

	return (
		<DirectionProvider>
			<FocusOutsideContext.Provider value={ focusOutsideProps }>
				<_Combobox.Root { ...props } { ...rootProps } />
			</FocusOutsideContext.Provider>
		</DirectionProvider>
	);
}
