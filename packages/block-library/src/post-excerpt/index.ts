import { postExcerpt as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import transforms from './transforms';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { PostExcerptAttributes } from './types';

const metadata =
	blockJson as BlockModule< PostExcerptAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PostExcerptAttributes >[ 'settings' ] = {
	icon,
	transforms,
	edit,
	deprecated,
};

export const init = () => initBlock( { name, metadata, settings } );
