import { __ } from '@wordpress/i18n';
import { buttons as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import transforms from './transforms';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import type { ButtonsAttributes } from './types';

const { name } = metadata;

export { metadata, name };

const TEMPLATE: NonNullable<
	BlockModule< ButtonsAttributes >[ 'settings' ]
>[ 'template' ] = [ [ 'core/button' ] ];

export const settings: BlockModule< ButtonsAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			layout: {
				type: 'flex',
				justifyContent: 'center',
			},
		},
		innerBlocks: [
			{
				name: 'core/button',
				attributes: { text: __( 'Find out more' ) },
			},
			{
				name: 'core/button',
				attributes: { text: __( 'Contact us' ) },
			},
		],
	},
	deprecated,
	transforms,
	template: TEMPLATE,
	templateInsertUpdatesSelection: true,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< ButtonsAttributes >[ 'metadata' ],
		settings,
	} );
