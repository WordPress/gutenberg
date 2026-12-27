import { termName as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { TermNameAttributes } from './types';

const metadata = blockJson as BlockModule< TermNameAttributes >[ 'metadata' ];
const { name } = blockJson;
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
		metadata,
		settings,
	} );
