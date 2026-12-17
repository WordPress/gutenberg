import { formatListNumbered as icon } from '@wordpress/icons';
import { registerFormatType } from '@wordpress/rich-text';
import initBlock from '../utils/init-block';
import edit from './edit';
import blockJson from './block.json';
import { formatName, format } from './format';
import type { BlockModule } from '../utils/types';

const metadata: BlockModule[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	edit,
};

export const init = () => {
	registerFormatType( formatName, format );
	initBlock( {
		name,
		metadata,
		settings,
	} );
};
