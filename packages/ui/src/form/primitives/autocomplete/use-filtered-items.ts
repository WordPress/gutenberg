import { Autocomplete as BaseAutocomplete } from '@base-ui/react/autocomplete';

/**
 * Returns the items currently visible after the autocomplete's client-side
 * filter.
 * For a grouped list, returns the groups that have visible items, each with
 * only those items. The length is then the number of groups, not of items.
 *
 * Call this from a descendant of `Autocomplete.Root`.
 */
export function useFilteredItems< T >(): ReadonlyArray< T > {
	return BaseAutocomplete.useFilteredItems< T >();
}
