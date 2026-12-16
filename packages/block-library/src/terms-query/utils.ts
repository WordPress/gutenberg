import { store as coreStore } from '@wordpress/core-data';
import type { Taxonomy } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';

/**
 * Retrieve publicly-queryable taxonomies.
 *
 * @return Array of public taxonomy objects, or `undefined` while they load.
 */
export function usePublicTaxonomies(): Taxonomy[] | undefined {
	const taxonomies = useSelect( ( select ) => {
		const { getTaxonomies, hasFinishedResolution } = select( coreStore );
		const query = { per_page: -1 };
		const records = getTaxonomies( query );
		// A failed request, such as a 403, finishes without records.
		return hasFinishedResolution( 'getTaxonomies', [ query ] )
			? ( records ?? [] )
			: undefined;
	}, [] );
	return useMemo(
		() =>
			taxonomies?.filter(
				( { visibility } ) => visibility?.publicly_queryable
			),
		[ taxonomies ]
	);
}
