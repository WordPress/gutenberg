import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import icon from './icon';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { SiteTaglineAttributes } from './types';

const metadata =
	blockJson as BlockModule< SiteTaglineAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< SiteTaglineAttributes >[ 'settings' ] = {
	icon,
	edit,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
