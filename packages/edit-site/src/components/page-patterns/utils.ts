import type { PatternItem } from './types';

export const filterOutDuplicatesByName = (
	currentItem: Pick< PatternItem, 'name' >,
	index: number,
	items: Pick< PatternItem, 'name' >[]
) => index === items.findIndex( ( item ) => currentItem.name === item.name );
