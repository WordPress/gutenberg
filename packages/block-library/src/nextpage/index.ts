import { pageBreak as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';

const metadata: BlockModule[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	example: {},
	transforms,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
