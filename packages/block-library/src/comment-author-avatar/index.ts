import { commentAuthorAvatar as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { CommentAuthorAvatarAttributes } from './types';

const metadata: BlockModule< CommentAuthorAvatarAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< CommentAuthorAvatarAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
