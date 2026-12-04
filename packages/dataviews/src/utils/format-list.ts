import { __, formatList as i18nFormatList } from '@wordpress/i18n';

/**
 * Joins list items with the conjunction ("and") of the current locale.
 *
 * This package can be bundled by plugins that load `@wordpress/i18n` from an
 * older WordPress version, whose `wp.i18n` has no `formatList()`. In that case
 * the items are joined with the translatable list item separator.
 *
 * @param items List items to join.
 *
 * @return The formatted list.
 */
export default function formatList( items: string[] ): string {
	if ( typeof i18nFormatList === 'function' ) {
		return i18nFormatList( items );
	}
	return items.join(
		/* translators: Used between list items, there is a space after the comma. */
		__( ', ' ) // eslint-disable-line @wordpress/i18n-no-flanking-whitespace
	);
}
