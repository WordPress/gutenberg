import { column as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import type { ColumnAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< ColumnAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< ColumnAttributes >[ 'metadata' ],
		settings,
	} );
