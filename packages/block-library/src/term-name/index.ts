import { termName as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { TermNameAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< TermNameAttributes >[ 'settings' ] = {
	icon,
	example: {},
	edit,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata: metadata as BlockModule< TermNameAttributes >[ 'metadata' ],
		settings,
	} );
