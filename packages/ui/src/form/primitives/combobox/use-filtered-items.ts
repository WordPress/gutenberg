import { Combobox as BaseCombobox } from '@base-ui/react/combobox';

/**
 * Returns the items currently visible after the combobox's client-side filter.
 * For a grouped list, returns the groups that have visible items, each with
 * only those items. The length is then the number of groups, not of items.
 *
 * Call this from a descendant of `Combobox.Root`.
 */
export function useFilteredItems< T >(): ReadonlyArray< T > {
	return BaseCombobox.useFilteredItems< T >();
}
