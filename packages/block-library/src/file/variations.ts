import type { BlockVariation } from '@wordpress/blocks';
import { _x } from '@wordpress/i18n';
import type { FileAttributes } from './types';

const variations: Array<
	Partial< BlockVariation< FileAttributes > > & { name: string }
> = [
	{
		name: 'default',
		isDefault: true,
		// Translatable defaults can't live in `block.json`, so set it here.
		attributes: {
			downloadButtonText: _x( 'Download', 'button label' ),
		},
	},
];

export default variations;
