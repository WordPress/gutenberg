import { _x } from '@wordpress/i18n';
import { home } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import type { BlockModule } from '../utils/types';
import type { HomeLinkAttributes } from './types';

const metadata: BlockModule< HomeLinkAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< HomeLinkAttributes >[ 'settings' ] = {
	icon: home,

	edit,

	save,

	example: {
		attributes: {
			label: _x( 'Home Link', 'block example' ),
		},
	},
};

export const init = () => initBlock( { name, metadata, settings } );
