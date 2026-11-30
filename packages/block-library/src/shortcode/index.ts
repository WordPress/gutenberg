import { shortcode as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import save from './save';
import transforms from './transforms';
import metadata from './block.json';
import type { ShortcodeAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< ShortcodeAttributes >[ 'settings' ] = {
	icon,
	transforms,
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
