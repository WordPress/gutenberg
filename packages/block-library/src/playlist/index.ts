import { playlist as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import transforms from './transforms';
import type { BlockModule } from '../utils/types';
import type { PlaylistAttributes } from './types';

const metadata: BlockModule< PlaylistAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PlaylistAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
	transforms,
};

export const init = () => initBlock( { name, metadata, settings } );
