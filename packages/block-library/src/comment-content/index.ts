import { commentContent as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { CommentContentAttributes } from './types';

const metadata =
	blockJson as BlockModule< CommentContentAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< CommentContentAttributes >[ 'settings' ] = {
	icon,
	edit,
	deprecated,
	example: {},
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
