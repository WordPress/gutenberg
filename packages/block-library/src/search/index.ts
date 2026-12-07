import type { BlockVariation } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { search as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import variations from './variations';
import type { SearchAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< SearchAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: { buttonText: __( 'Search' ), label: __( 'Search' ) },
		viewportWidth: 400,
	},
	variations: variations as BlockVariation< SearchAttributes >[],
	edit,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< SearchAttributes >[ 'metadata' ],
		settings,
	} );
