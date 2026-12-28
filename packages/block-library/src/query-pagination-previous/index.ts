import { queryPaginationPrevious as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { QueryPaginationPreviousAttributes } from './types';

const metadata: BlockModule< QueryPaginationPreviousAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< QueryPaginationPreviousAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () => initBlock( { name, metadata, settings } );
