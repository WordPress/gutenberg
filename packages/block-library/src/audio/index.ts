import { audio as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { AudioAttributes } from './types';

const metadata: BlockModule< AudioAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< AudioAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			src: 'https://upload.wikimedia.org/wikipedia/commons/d/dd/Armstrong_Small_Step.ogg',
		},
		viewportWidth: 350,
	},
	transforms,
	deprecated,
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
