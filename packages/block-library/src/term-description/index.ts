import { termDescription as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';

const metadata = blockJson as BlockModule[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	edit,
	example: {},
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
