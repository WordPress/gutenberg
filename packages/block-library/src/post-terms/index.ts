import { postCategories as icon } from '@wordpress/icons';
import { addFilter } from '@wordpress/hooks';
import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import enhanceVariations from './hooks';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { PostTermsAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< PostTermsAttributes >[ 'settings' ] = {
	icon,
	edit,
	deprecated,
};

export const init = () => {
	addFilter(
		'blocks.registerBlockType',
		'core/template-part',
		enhanceVariations
	);

	return initBlock( {
		name,
		metadata: metadata as BlockModule< PostTermsAttributes >[ 'metadata' ],
		settings,
	} );
};
