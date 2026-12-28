import type { BlockVariation } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { search as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import deprecated from './deprecated';
import edit from './edit';
import variations from './variations';
import type { SearchAttributes } from './types';

const metadata = blockJson as BlockModule< SearchAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< SearchAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: { buttonText: __( 'Search' ), label: __( 'Search' ) },
		viewportWidth: 400,
	},
	variations: variations as BlockVariation< SearchAttributes >[],
	edit,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
