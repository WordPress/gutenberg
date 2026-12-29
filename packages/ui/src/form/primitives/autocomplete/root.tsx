import { Autocomplete as _Autocomplete } from '@base-ui/react/autocomplete';
import type { AutocompleteRootProps } from './types';
import { DirectionProvider } from '../../../utils/direction-provider';
import { useCloseOnFrameFocus } from '../../../utils/use-close-on-frame-focus';
import { AutocompleteGridContext, AutocompletePopupContext } from './context';

/**
 * Low-level primitive for an autocomplete input that suggests options as
 * you type. Unlike `Combobox`, the input can contain free-form text and
 * suggestions only optionally autocomplete the text.
 *
 * There are currently no plans for higher-level components of this primitive in this package.
 * Use the primitives directly, and remember to label the input field,
 * usually by using the `Field` component.
 */
export const Root: typeof _Autocomplete.Root = function Root(
	props: AutocompleteRootProps
) {
	const frameFocusProps = useCloseOnFrameFocus<
		_Autocomplete.Root.Actions,
		_Autocomplete.Root.OpenChangeEventDetails
	>( props );

	return (
		<AutocompleteGridContext.Provider value={ Boolean( props.grid ) }>
			<AutocompletePopupContext.Provider value={ false }>
				<DirectionProvider>
					<_Autocomplete.Root { ...props } { ...frameFocusProps } />
				</DirectionProvider>
			</AutocompletePopupContext.Provider>
		</AutocompleteGridContext.Provider>
	);
};
