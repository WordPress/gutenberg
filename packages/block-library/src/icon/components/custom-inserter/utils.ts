import type { IconCollection, IconGroup, IconRecord } from '../../types';

/**
 * Groups icons by collection, in the order of `collections`.
 *
 * @param icons       Icons, each with a `collection` slug.
 * @param collections Icon collections, each with a `slug` and `label`.
 * @return Groups, each with a `slug`, `label` and `icons`.
 */
export function groupIconsByCollection(
	icons: IconRecord[],
	collections: IconCollection[]
): IconGroup[] {
	const groups = new Map< string, IconGroup >(
		collections.map( ( { slug, label } ) => [
			slug,
			{ slug, label, icons: [] },
		] )
	);

	icons.forEach( ( icon ) => {
		groups.get( icon.collection! )?.icons.push( icon );
	} );

	return [ ...groups.values() ].filter( ( group ) => group.icons.length );
}
