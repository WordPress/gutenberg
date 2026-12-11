import { termCount as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import type { BlockModule } from '../utils/types';
import type { TermCountAttributes } from './types';

const metadata: BlockModule< TermCountAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< TermCountAttributes >[ 'settings' ] = {
	icon,
	example: {},
	edit,
};

export const init = () => initBlock( { name, metadata, settings } );
