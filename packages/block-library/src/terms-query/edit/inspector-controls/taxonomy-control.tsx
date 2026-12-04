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
	const taxonomyOptions = addUnavailableItem(
		taxonomies?.map( ( taxonomy ) => ( {
			label: taxonomy.name,
			value: taxonomy.slug,
		} ) ),
		value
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
