import { playlistTrack as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import type { BlockModule } from '../utils/types';
import type { PlaylistTrackAttributes } from './types';

const metadata: BlockModule< PlaylistTrackAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PlaylistTrackAttributes >[ 'settings' ] = {
	icon,
	edit,
};

export const init = () => initBlock( { name, metadata, settings } );
