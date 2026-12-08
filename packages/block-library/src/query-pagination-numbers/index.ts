import { queryPaginationNumbers as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { QueryPaginationNumbersAttributes } from './types';

const metadata: BlockModule< QueryPaginationNumbersAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< QueryPaginationNumbersAttributes >[ 'settings' ] =
	{
		icon,
		edit,
		example: {},
	};

export const init = () => initBlock( { name, metadata, settings } );
