import { pages } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { PageListAttributes } from './types';

const metadata: BlockModule< PageListAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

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
