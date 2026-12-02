import type { BlockVariation } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import icon from './icon';
import variations from './variations';
import type { IconAttributes } from './types';

const { name } = metadata;
export { metadata, name };
export const settings: BlockModule< IconAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			icon: 'core/info',
			style: {
				dimensions: {
					width: '48px',
				},
			},
		},
	},
	variations: variations as BlockVariation< IconAttributes >[],
	edit,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< IconAttributes >[ 'metadata' ],
		settings,
	} );
