import { postCommentsCount as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import transforms from './transforms';
import deprecated from './deprecated';

const { name } = metadata;
export { name };

const typedMetadata = metadata as unknown as BlockModule[ 'metadata' ];
export { typedMetadata as metadata };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	edit,
	transforms,
	deprecated,
};

export const init = () =>
	initBlock( { name, metadata: typedMetadata, settings } );
