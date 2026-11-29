import { postAuthor as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import transforms from './transforms';
import type { PostAuthorNameAttributes } from './types';

const { name } = metadata;
export { name };

const typedMetadata =
	metadata as BlockModule< PostAuthorNameAttributes >[ 'metadata' ];
export { typedMetadata as metadata };

export const settings: BlockModule< PostAuthorNameAttributes >[ 'settings' ] = {
	icon,
	transforms,
	edit,
	deprecated,
};

export const init = () =>
	initBlock( { name, metadata: typedMetadata, settings } );
