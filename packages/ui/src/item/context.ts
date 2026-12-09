import { createContext, useContext } from '@wordpress/element';
import type { RefObject } from 'react';
import type { Density, GroupVariant, ReorderDetails } from './types';

/**
 * The variant of the group a row is in, or `null` outside an `Item.Group`.
 * A row outside a group renders no list item and uses its own `density`
 * prop. Inside a group, rows inherit the density of the group through CSS.
 */
export const GroupContext = createContext< GroupVariant | null >( null );

/**
 * What a sortable `Item.Group` shares with its rows: `null` unless the
 * group has `onReorder`. Rows pass it on to their `Item.ReorderHandle`
 * through `RowContext`, and reset it for anything further down.
 */
export type SortableContextValue = {
	listRef: RefObject< HTMLUListElement | null >;
	density: Density;
	onReorder: ( details: ReorderDetails ) => void;
};

export const SortableContext = createContext< SortableContextValue | null >(
	null
);

export type RowPart = 'label' | 'description' | 'meta';

export type RowContextValue = {
	labelId: string;
	descriptionId: string;
	metaId: string;
	/**
	 * Called by a part when it mounts, so the row knows which of its parts
	 * exist. Returns the matching unregister.
	 */
	register: ( part: RowPart ) => () => void;
	/**
	 * Whether the row itself is a link or a button. Its label is then
	 * exposed to assistive technology only as the name of that control.
	 */
	isActivatable: boolean;
	/**
	 * The group the row is sorted in, or `null` when it is not sortable.
	 */
	sortable: SortableContextValue | null;
	/**
	 * The list item of the row, which moves when the row is dragged.
	 */
	itemRef: RefObject< HTMLLIElement | null >;
};

export const RowContext = createContext< RowContextValue | null >( null );

/**
 * The row a part belongs to.
 *
 * @param part The part's name, used in the error when it is misplaced.
 */
export function useRowContext( part: string ) {
	const context = useContext( RowContext );

	if ( ! context && process.env.NODE_ENV !== 'production' ) {
		throw new Error(
			`Item: <Item.${ part }> must be rendered inside an <Item.LinkRow>, <Item.ButtonRow> or <Item.ContentRow>.`
		);
	}

	return context;
}
