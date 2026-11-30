import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import icon from './icon';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { SiteTaglineAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< SiteTaglineAttributes >[ 'settings' ] = {
	icon,
	edit,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as BlockModule< SiteTaglineAttributes >[ 'metadata' ],
		settings,
	} );
