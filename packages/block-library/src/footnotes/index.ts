import { formatListNumbered as icon } from '@wordpress/icons';
import { registerFormatType } from '@wordpress/rich-text';
import initBlock from '../utils/init-block';
import edit from './edit';
import metadata from './block.json';
import { formatName, format } from './format';
import type { BlockModule } from '../utils/types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	edit,
};

export const init = () => {
	registerFormatType(
		formatName,
		format as Parameters< typeof registerFormatType >[ 1 ]
	);
	initBlock( {
		name,
		metadata: metadata as unknown as BlockModule[ 'metadata' ],
		settings,
	} );
};
