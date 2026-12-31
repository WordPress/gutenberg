import { __ } from '@wordpress/i18n';
import { quote as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { QuoteAttributes } from './types';

const metadata = blockJson as BlockModule< QuoteAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

const TEMPLATE: NonNullable<
	BlockModule< QuoteAttributes >[ 'settings' ]
>[ 'template' ] = [ [ 'core/paragraph', {} ] ];

export const settings: BlockModule< QuoteAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			citation: __( 'Julio Cortázar' ),
		},
		innerBlocks: [
			{
				name: 'core/paragraph',
				attributes: {
					content: __( 'In quoting others, we cite ourselves.' ),
				},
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

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
