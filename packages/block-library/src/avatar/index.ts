import { commentAuthorAvatar as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import type { AvatarAttributes } from './types';

const { name } = metadata;
export { name };

const typedMetadata =
	metadata as unknown as BlockModule< AvatarAttributes >[ 'metadata' ];
export { typedMetadata as metadata };

export const settings: BlockModule< AvatarAttributes >[ 'settings' ] = {
	icon,
	edit,
	example: {},
};

export const init = () =>
	initBlock( { name, metadata: typedMetadata, settings } );
