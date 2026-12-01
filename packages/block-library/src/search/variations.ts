import type { BlockVariation } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import type { SearchAttributes } from './types';

const variations: Array<
	Partial< BlockVariation< SearchAttributes > > & { name: string }
> = [
	{
		name: 'default',
		isDefault: true,
		attributes: { buttonText: __( 'Search' ), label: __( 'Search' ) },
	},
];

export default variations;
