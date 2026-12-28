import { __ } from '@wordpress/i18n';
import icon from './icon';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';

const { name } = metadata;

export { metadata, name };

const TEMPLATE: NonNullable< BlockModule[ 'settings' ] >[ 'template' ] = [
	[ 'core/description-term' ],
	[ 'core/description-detail' ],
];

export const settings: BlockModule[ 'settings' ] = {
	icon,
	example: {
		innerBlocks: [
			{
				name: 'core/description-term',
				attributes: { content: __( 'Term' ) },
			},
			{
				name: 'core/description-detail',
				attributes: { content: __( 'Description' ) },
			},
		],
	},
	template: TEMPLATE,
	templateInsertUpdatesSelection: true,
	transforms,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata: metadata as unknown as BlockModule[ 'metadata' ],
		settings,
	} );
