import { postAuthor as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import transforms from './transforms';
import type { PostAuthorNameAttributes } from './types';

const metadata =
	blockJson as BlockModule< PostAuthorNameAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PostAuthorNameAttributes >[ 'settings' ] = {
	icon,
	transforms,
	edit,
	deprecated,
};

export const init = () => initBlock( { name, metadata, settings } );
