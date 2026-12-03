import type { BlockVariation } from '@wordpress/blocks';
import type { IconAttributes } from './types';

const variations: Array<
	Partial< BlockVariation< IconAttributes > > & { name: string }
> = [
	{
		name: 'default',
		isDefault: true,
		attributes: { icon: 'core/info' },
	},
];

export default variations;
