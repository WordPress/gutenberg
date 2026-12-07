import { tabList as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import edit from './edit';
import save from './save';
import metadata from './block.json';
import type { BlockModule } from '../utils/types';
import type { TabListAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< TabListAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< TabListAttributes >[ 'metadata' ],
		settings,
	} );
