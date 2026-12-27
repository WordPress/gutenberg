import { tabList as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import edit from './edit';
import save from './save';
import blockJson from './block.json';
import type { BlockModule } from '../utils/types';
import type { TabListAttributes } from './types';

const metadata: BlockModule< TabListAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< TabListAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
