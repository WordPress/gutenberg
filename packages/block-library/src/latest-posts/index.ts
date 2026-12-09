import { postList as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import type { BlockModule } from '../utils/types';
import type { LatestPostsAttributes } from './types';

const metadata: BlockModule< LatestPostsAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< LatestPostsAttributes >[ 'settings' ] = {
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
