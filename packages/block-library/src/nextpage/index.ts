import { pageBreak as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';

const { name } = metadata;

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
		metadata: metadata as unknown as BlockModule[ 'metadata' ],
		settings,
	} );
