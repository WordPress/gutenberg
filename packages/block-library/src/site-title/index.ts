import { mapMarker as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import transforms from './transforms';
import type { BlockModule } from '../utils/types';
import type { SiteTitleAttributes } from './types';

const metadata = blockJson as BlockModule< SiteTitleAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< SiteTitleAttributes >[ 'settings' ] = {
	icon,
	example: {
		viewportWidth: 350,
		attributes: {
			style: {
				typography: {
					textAlign: 'center',
				},
			},
		},
	},
	edit,
	transforms,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
