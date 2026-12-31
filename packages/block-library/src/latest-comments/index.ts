import { comment as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import type { LatestCommentsAttributes } from './types';

const metadata: BlockModule< LatestCommentsAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< LatestCommentsAttributes >[ 'settings' ] = {
	icon,
	example: {},
	edit,
	deprecated,
};

export const init = () => initBlock( { name, metadata, settings } );
