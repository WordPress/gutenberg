import type { Block } from '@wordpress/blocks';
import type { Order } from './order-options';
import type { GalleryImageBlockAttributes, GalleryMedia } from './types';

/**
 * Returns the value an image block is ordered by, or `undefined` when it has no
 * resolved attachment record to take it from.
 *
 * @param block     A `core/image` inner block.
 * @param mediaById Attachment records for the gallery's images, by id.
 * @param orderby   `date` or `title`.
 * @return The sort key.
 */
function getSortKey(
	block: Block< GalleryImageBlockAttributes >,
	mediaById: Map< number, GalleryMedia >,
	orderby: Order[ 'orderby' ]
): string | undefined {
	const record = block.attributes.id
		? mediaById.get( block.attributes.id )
		: undefined;
	if ( ! record ) {
		return undefined;
	}
	if ( orderby === 'title' ) {
		// The media is fetched in the default (view) context, so `rendered`
		// is the usual source; `raw` is only present with the edit context.
		return record.title?.raw ?? record.title?.rendered ?? '';
	}
	return record.date ?? '';
}

/**
 * Whether there's anything to sort: at least two image blocks with a resolved
 * attachment record. With fewer, sorting is a no-op, so the sort options are
 * disabled.
 *
 * @param blocks    The gallery's `core/image` inner blocks.
 * @param mediaById Attachment records for the gallery's images, by id.
 * @return Whether the images can be sorted.
 */
export function hasSortableImages(
	blocks: Block< GalleryImageBlockAttributes >[],
	mediaById: Map< number, GalleryMedia >
): boolean {
	let sortableCount = 0;
	for ( const block of blocks ) {
		if ( ! block.attributes.id || ! mediaById.has( block.attributes.id ) ) {
			continue;
		}
		sortableCount++;
		if ( sortableCount > 1 ) {
			return true;
		}
	}
	return false;
}

/**
 * Compares two sort keys for the given field. Titles use a natural,
 * case-insensitive comparison so `IMG_2` sorts before `IMG_10`; dates are ISO
 * 8601 strings, so a plain string comparison orders them chronologically.
 *
 * @param a       First key.
 * @param b       Second key.
 * @param orderby `date` or `title`.
 * @return Negative when `a` sorts first, positive when `b` does.
 */
function compareKeys(
	a: string,
	b: string,
	orderby: Order[ 'orderby' ]
): number {
	if ( orderby === 'title' ) {
		return a.localeCompare( b, undefined, {
			numeric: true,
			sensitivity: 'base',
		} );
	}
	if ( a === b ) {
		return 0;
	}
	return a < b ? -1 : 1;
}

/**
 * Sorts a static gallery's image blocks by an attachment field.
 *
 * Blocks without an `id`, or whose attachment record isn't in `mediaById` (still
 * loading, or deleted from the library), can't be placed, so they keep their
 * relative order and move to the end. Blocks with equal keys likewise keep
 * their relative order (`Array.prototype.sort` is stable), so re-applying the
 * current order is a no-op.
 *
 * @param blocks        The gallery's `core/image` inner blocks.
 * @param mediaById     Attachment records for the gallery's images, by id.
 * @param order         The order to apply.
 * @param order.orderby `date` or `title`.
 * @param order.order   `asc` or `desc`.
 * @return A new array holding the same block objects, sorted.
 */
export function sortImageBlocks(
	blocks: Block< GalleryImageBlockAttributes >[],
	mediaById: Map< number, GalleryMedia >,
	{ orderby, order }: Order
): Block< GalleryImageBlockAttributes >[] {
	const direction = order === 'desc' ? -1 : 1;
	const keys = new Map(
		blocks.map( ( block ) => [
			block,
			getSortKey( block, mediaById, orderby ),
		] )
	);

	return blocks.toSorted( ( a, b ) => {
		const keyA = keys.get( a );
		const keyB = keys.get( b );
		if ( keyA === undefined || keyB === undefined ) {
			if ( keyA === keyB ) {
				return 0;
			}
			return keyA === undefined ? 1 : -1;
		}
		return compareKeys( keyA, keyB, orderby ) * direction;
	} );
}
