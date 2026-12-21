import { time as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import variations from './variations';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { PostTimeToReadAttributes } from './types';

const metadata =
	blockJson as BlockModule< PostTimeToReadAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PostTimeToReadAttributes >[ 'settings' ] = {
	icon,
	edit,
	variations,
	example: {},
	deprecated,
};

export const init = () => initBlock( { name, metadata, settings } );
