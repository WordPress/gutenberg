import type { BlockVariation } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import icon from './icon';
import variations from './variations';
import type { IconAttributes } from './types';

const metadata = blockJson as BlockModule< IconAttributes >[ 'metadata' ];
const { name } = blockJson;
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
		metadata,
		settings,
	} );
