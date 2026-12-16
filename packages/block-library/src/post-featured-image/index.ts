import { postFeaturedImage as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import type { BlockModule } from '../utils/types';
import type { PostFeaturedImageAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< PostFeaturedImageAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< PostFeaturedImageAttributes >[ 'metadata' ],
		settings,
	} );
