import type { NormalizedField, View } from '../types';

/**
 * The value of `Field.enableSorting` that declares a field holds a
 * user-defined order. Sorting by a manual field enables drag-to-reorder.
 */
export const MANUAL_SORTING = 'manual';

/**
 * The position at which a moved item lands, relative to its target item.
 */
export type MovePosition = 'before' | 'after';

/**
 * Whether the given field declares a user-defined order.
 *
 * @param field The field to check.
 * @return Whether the field is a manual order field.
 */
export function isManualSortField< Item >(
	field: NormalizedField< Item > | undefined
): boolean {
	return field?.enableSorting === MANUAL_SORTING;
}

/**
 * Returns the field currently sorted by the view, when it holds a
 * user-defined order.
 *
 * @param fields The normalized fields.
 * @param view   The current view.
 * @return The manual order field sorted by, or undefined.
 */
export function getSortedManualField< Item >(
	fields: NormalizedField< Item >[],
	view: View
): NormalizedField< Item > | undefined {
	if ( ! view.sort?.field ) {
		return undefined;
	}
	const sortedField = fields.find(
		( field ) => field.id === view.sort!.field
	);
	if ( sortedField && isManualSortField( sortedField ) ) {
		return sortedField;
	}
	return undefined;
}

/**
 * Whether the view's configuration keeps the list a single, unbroken sequence
 * of the complete dataset. Search, filters, and grouping each hide items from
 * the rendered order, so a dropped position would be ambiguous even when the
 * rendered subset fits in a single page.
 *
 * @param view The current view.
 * @return Whether the view allows reordering.
 */
export function isViewReorderable( view: View ): boolean {
	return ! view.search && ! view.filters?.length && ! view.groupBy?.field;
}

/**
 * Whether the complete dataset is visible, meaning the rendered order is the
 * actual sequence: no item is hidden by pagination or a partial infinite
 * scroll window. Reordering an incomplete list is ambiguous, as hidden items
 * may sit between the visible rows.
 *
 * @param data                      The rendered items.
 * @param paginationInfo            The pagination totals of the dataset.
 * @param paginationInfo.totalItems
 * @param paginationInfo.totalPages
 */
export function isCompleteListVisible(
	data: unknown[],
	paginationInfo: { totalItems: number; totalPages?: number }
): boolean {
	return (
		data.length > 0 &&
		data.length === paginationInfo.totalItems &&
		( paginationInfo.totalPages ?? 1 ) === 1
	);
}

/**
 * Returns the drop position implied by hovering the given indexes:
 * dragging up inserts the source before the target, dragging down after it.
 *
 * @param sourceIndex The index of the item being moved.
 * @param targetIndex The index of the hovered item.
 * @return The move position relative to the target item.
 */
export function getMovePosition(
	sourceIndex: number,
	targetIndex: number
): MovePosition {
	return targetIndex < sourceIndex ? 'before' : 'after';
}
