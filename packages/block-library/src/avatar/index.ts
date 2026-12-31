import { commentAuthorAvatar as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { AvatarAttributes } from './types';

const metadata: BlockModule< AvatarAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< AvatarAttributes >[ 'settings' ] = {
	icon,
	edit,
	example: {},
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
