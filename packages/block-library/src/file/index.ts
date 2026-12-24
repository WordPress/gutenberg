import type { BlockDeprecation, BlockVariation } from '@wordpress/blocks';
import { _x } from '@wordpress/i18n';
import { file as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import variations from './variations';
import type { FileAttributes } from './types';

const metadata: BlockModule< FileAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< FileAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			href: 'https://upload.wikimedia.org/wikipedia/commons/d/dd/Armstrong_Small_Step.ogg',
			fileName: _x( 'Armstrong_Small_Step', 'Name of the file' ),
		},
	},
	transforms,
	deprecated: deprecated as BlockDeprecation< FileAttributes >[],
	edit,
	save,
	variations: variations as BlockVariation< FileAttributes >[],
};

export const init = () => initBlock( { name, metadata, settings } );
