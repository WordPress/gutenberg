import { resizeCornerNE as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import transforms from './transforms';
import save from './save';
import type { SpacerAttributes } from './types';

const metadata = blockJson as BlockModule< SpacerAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings = {
	icon,
	transforms,
	edit,
	save,
	deprecated,
} as BlockModule< SpacerAttributes >[ 'settings' ];

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
