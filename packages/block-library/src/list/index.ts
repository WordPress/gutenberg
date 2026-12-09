import { list as icon } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { ListAttributes } from './types';

const metadata = blockJson as BlockModule< ListAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

const TEMPLATE: NonNullable<
	BlockModule< ListAttributes >[ 'settings' ]
>[ 'template' ] = [ [ 'core/list-item' ] ];

const settings: BlockModule< ListAttributes >[ 'settings' ] = {
	icon,
	example: {
		innerBlocks: [
			{
				name: 'core/list-item',
				attributes: { content: __( 'Alice.' ) },
			},
			{
				name: 'core/list-item',
				attributes: { content: __( 'The White Rabbit.' ) },
			},
			{
				name: 'core/list-item',
				attributes: { content: __( 'The Cheshire Cat.' ) },
			},
			{
				name: 'core/list-item',
				attributes: { content: __( 'The Mad Hatter.' ) },
			},
			{
				name: 'core/list-item',
				attributes: { content: __( 'The Queen of Hearts.' ) },
			},
		],
	},
	transforms,
	template: TEMPLATE,
	templateInsertUpdatesSelection: true,
	edit,
	save,
	deprecated,
};

export { settings };

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
