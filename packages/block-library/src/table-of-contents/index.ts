import type { BlockDeprecation } from '@wordpress/blocks';
import { tableOfContents as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import blockJson from './block.json';
import edit from './edit';
import type { TableOfContentsAttributes } from './types';

const metadata: BlockModule< TableOfContentsAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< TableOfContentsAttributes >[ 'settings' ] =
	{
		icon,
		deprecated:
			deprecated as BlockDeprecation< TableOfContentsAttributes >[],
		edit,
		example: {},
	};

export const init = () => initBlock( { name, metadata, settings } );
