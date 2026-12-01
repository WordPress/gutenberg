import { store as coreStore } from '@wordpress/core-data';
import type { Taxonomy } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';

/**
 * Retrieve publicly-queryable taxonomies.
 *
 * @return Array of public taxonomy objects.
 */
export function usePublicTaxonomies(): Taxonomy[] {
	const taxonomies = useSelect(
		( select ) => select( coreStore ).getTaxonomies( { per_page: -1 } ),
		[]
	);
	return useMemo( () => {
		return (
			taxonomies?.filter(
				( { visibility } ) => visibility?.publicly_queryable
			) || []
		);
	}, [ taxonomies ] );
}
