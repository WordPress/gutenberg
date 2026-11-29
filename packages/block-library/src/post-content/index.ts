import { postContent as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import type { PostContentAttributes } from './types';

const { name } = metadata;
export { name };

const typedMetadata =
	metadata as unknown as BlockModule< PostContentAttributes >[ 'metadata' ];
export { typedMetadata as metadata };

export const settings: BlockModule< PostContentAttributes >[ 'settings' ] = {
	icon,
	edit,
};

export const init = () =>
	initBlock( { name, metadata: typedMetadata, settings } );
