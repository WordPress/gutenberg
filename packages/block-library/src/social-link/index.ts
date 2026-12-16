import { share as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import edit from './edit';
import blockJson from './block.json';
import variations from './variations';
import type { BlockModule } from '../utils/types';
import type { SocialLinkAttributes } from './types';

const metadata: BlockModule< SocialLinkAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< SocialLinkAttributes >[ 'settings' ] = {
	icon,
	edit,
	variations,
};

export const init = () => initBlock( { name, metadata, settings } );
