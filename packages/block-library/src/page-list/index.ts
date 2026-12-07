import { pages } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import type { PageListAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< PageListAttributes >[ 'settings' ] = {
	icon: pages,
	example: {},
	edit,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
