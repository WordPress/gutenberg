import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { SelectControl } from '@wordpress/ui';
import { addUnavailableItem } from '../../../utils/add-unavailable-item';
import { usePublicTaxonomies } from '../../utils';
import type { TaxonomyControlProps } from '../../types';

export default function TaxonomyControl( {
	value,
	onChange,
	...props
}: TaxonomyControlProps ) {
	const taxonomies = usePublicTaxonomies();
	// The name of a saved taxonomy that isn't publicly queryable.
	const taxonomyName = useSelect(
		( select ) =>
			select( coreStore )
				.getTaxonomies( { per_page: -1 } )
				?.find( ( taxonomy ) => taxonomy.slug === value )?.name,
		[ value ]
	);
	const taxonomyOptions = addUnavailableItem(
		taxonomies?.map( ( taxonomy ) => ( {
			label: taxonomy.name,
			value: taxonomy.slug,
		} ) ),
		value,
		taxonomyName
	);

	return (
		<SelectControl
			items={ taxonomyOptions }
			value={
				taxonomyOptions.find( ( item ) => item.value === value ) ?? null
			}
			onValueChange={ ( item ) => {
				if ( item && item.value !== value ) {
					onChange( item.value! );
				}
			} }
			{ ...props }
		/>
	);
}
