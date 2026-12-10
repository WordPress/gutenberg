import { LoadingIndicator } from '../combobox/loading-indicator';
import { Item } from '../combobox/item';
import { ItemDescription } from '../combobox/item-description';
import { ItemLabel } from '../combobox/item-label';
import { ChipWithRemove } from '../combobox/chip-with-remove';
import { Group } from '../combobox/group';
import { GroupLabel } from '../combobox/group-label';
import { Separator } from '../combobox/separator';
import { Collection } from '../combobox/collection';
import { Positioner } from '../combobox/positioner';
import { useFilteredItems } from '../combobox/use-filtered-items';
import { SearchableChipSelect as _SearchableChipSelect } from './searchable-chip-select';

Item.displayName = 'SearchableChipSelect.Item';
ItemLabel.displayName = 'SearchableChipSelect.ItemLabel';
ItemDescription.displayName = 'SearchableChipSelect.ItemDescription';
ChipWithRemove.displayName = 'SearchableChipSelect.ChipWithRemove';
Group.displayName = 'SearchableChipSelect.Group';
GroupLabel.displayName = 'SearchableChipSelect.GroupLabel';
Positioner.displayName = 'SearchableChipSelect.Positioner';

/**
 * A low-level primitive for a searchable multi-selection field with chips, with
 * support for a creatable footer action. Prefer `SearchableChipSelectControl`
 * when using with a standard label and description.
 */
export const SearchableChipSelect = Object.assign( _SearchableChipSelect, {
	Item,
	ItemLabel,
	ItemDescription,
	LoadingIndicator,
	ChipWithRemove,
	Group,
	GroupLabel,
	Separator,
	Collection,
	Positioner,
	useFilteredItems,
} );
