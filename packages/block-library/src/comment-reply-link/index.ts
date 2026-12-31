import { commentReplyLink as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { CommentReplyLinkAttributes } from './types';

const metadata: BlockModule< CommentReplyLinkAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< CommentReplyLinkAttributes >[ 'settings' ] =
	{
		edit,
		icon,
		deprecated,
		example: {},
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
