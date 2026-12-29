import type { FontFamily } from '@wordpress/core-data';

/**
 * Compares two font families by name, for sorting.
 *
 * `setUIValuesNeeded` backfills `name` from `fontFamily` or `slug`, so a
 * theme.json preset that defines none of the three still has no name.
 *
 * @param a The first font family.
 * @param b The second font family.
 * @return A negative number, zero or a positive number, as `localeCompare` returns.
 */
export function compareFontsByName( a: FontFamily, b: FontFamily ): number {
	return ( a.name ?? '' ).localeCompare( b.name ?? '' );
}
