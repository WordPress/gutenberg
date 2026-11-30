import { resizeCornerNE as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import metadata from './block.json';
import transforms from './transforms';
import save from './save';
import type { SpacerAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings = {
	icon,
	transforms,
	edit,
	save,
	deprecated,
} as unknown as BlockModule< SpacerAttributes >[ 'settings' ];

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< SpacerAttributes >[ 'metadata' ],
		settings,
	} );
