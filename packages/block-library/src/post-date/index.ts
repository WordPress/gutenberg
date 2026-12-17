import { postDate as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import variations from './variations';
import type { BlockModule } from '../utils/types';
import type { PostDateAttributes } from './types';

const metadata = blockJson as BlockModule< PostDateAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PostDateAttributes >[ 'settings' ] = {
	icon,
	edit,
	deprecated,
	variations,
};

export const init = () => initBlock( { name, metadata, settings } );
