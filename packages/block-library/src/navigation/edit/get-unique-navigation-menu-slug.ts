import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs, cleanForSlug } from '@wordpress/url';

/**
 * How many suffixed slugs are tried after the slug of the title itself.
 */
const MAX_SUFFIX = 10;

/**
 * Decodes a slug WordPress stored percent encoded, so that it compares equal
 * to the characters `cleanForSlug()` leaves in place.
 *
 * @param slug A stored slug.
 *
 * @return The decoded slug, or the slug as given when it isn't valid encoding.
 */
function decodeSlug( slug: string ): string {
	try {
		return decodeURIComponent( slug );
	} catch {
		return slug;
	}
}

/**
 * Picks a slug no other Navigation Menu holds, for a menu about to be created.
 *
 * A new menu is saved as a draft until the user saves the post or template
 * holding the block, and WordPress gives a draft no slug of its own. A block
 * that references its menu by slug needs one straight away, so it is chosen
 * here from the title.
 *
 * WordPress does not keep a draft's slug unique, only a published one, so the
 * slug is checked against both. A slug taken anyway before the menu is
 * published is suffixed on publish, the same limit the rename modal has.
 *
 * @param title The title of the menu being created.
 *
 * @return A free slug, or `undefined` when none could be found.
 */
export default async function getUniqueNavigationMenuSlug(
	title: string
): Promise< string | undefined > {
	const base = cleanForSlug( title ) || 'navigation';
	const candidates = [
		base,
		...Array.from(
			{ length: MAX_SUFFIX - 1 },
			( _, index ) => `${ base }-${ index + 2 }`
		),
	];

	try {
		const takenMenus = await apiFetch< Array< { slug: string } > >( {
			path: addQueryArgs( '/wp/v2/navigation', {
				slug: candidates,
				status: [ 'publish', 'draft' ],
				per_page: candidates.length,
				context: 'edit',
				_fields: 'slug',
			} ),
		} );
		const takenSlugs = new Set(
			takenMenus.map( ( { slug } ) => decodeSlug( slug ) )
		);

		return candidates.find(
			( candidate ) => ! takenSlugs.has( candidate )
		);
	} catch {
		return undefined;
	}
}
