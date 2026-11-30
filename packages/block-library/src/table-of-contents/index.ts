import type { BlockDeprecation } from '@wordpress/blocks';
import { tableOfContents as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import metadata from './block.json';
import edit from './edit';
import type { TableOfContentsAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< TableOfContentsAttributes >[ 'settings' ] =
	{
		icon,
		deprecated:
			deprecated as unknown as BlockDeprecation< TableOfContentsAttributes >[],
		edit,
		example: {},
	};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< TableOfContentsAttributes >[ 'metadata' ],
		settings,
	} );
