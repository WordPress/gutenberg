import { __ } from '@wordpress/i18n';
import { link as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { ReadMoreAttributes } from './types';

const metadata = blockJson as BlockModule< ReadMoreAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< ReadMoreAttributes >[ 'settings' ] = {
	icon,
	edit,
	example: {
		attributes: {
			content: __( 'Read more' ),
		},
	},
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
