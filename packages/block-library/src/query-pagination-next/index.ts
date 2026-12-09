import { queryPaginationNext as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { QueryPaginationNextAttributes } from './types';

const metadata: BlockModule< QueryPaginationNextAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< QueryPaginationNextAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () => initBlock( { name, metadata, settings } );
