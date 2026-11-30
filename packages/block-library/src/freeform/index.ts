import { classic as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import type { FreeformAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< FreeformAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< FreeformAttributes >[ 'metadata' ],
		settings,
	} );
