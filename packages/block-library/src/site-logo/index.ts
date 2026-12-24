import { siteLogo as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import transforms from './transforms';
import type { SiteLogoAttributes } from './types';

const metadata: BlockModule< SiteLogoAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< SiteLogoAttributes >[ 'settings' ] = {
	icon,
	example: {},
	edit,
	transforms,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
