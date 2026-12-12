import { __ } from '@wordpress/i18n';
import { group as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import variations, { registerCanvasVariation } from './variations';
import type { GroupAttributes } from './types';

const metadata = blockJson as BlockModule< GroupAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< GroupAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			layout: {
				type: 'constrained',
				justifyContent: 'center',
			},
			style: {
				spacing: {
					padding: {
						top: '4em',
						right: '3em',
						bottom: '4em',
						left: '3em',
					},
				},
			},
		},
		innerBlocks: [
			{
				name: 'core/heading',
				attributes: {
					content: __( 'La Mancha' ),
					style: {
						typography: {
							textAlign: 'center',
						},
					},
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					style: {
						typography: {
							textAlign: 'center',
						},
					},
					content: __(
						'In a village of La Mancha, the name of which I have no desire to call to mind, there lived not long since one of those gentlemen that keep a lance in the lance-rack, an old buckler, a lean hack, and a greyhound for coursing.'
					),
				},
			},
			{
				name: 'core/spacer',
				attributes: {
					height: '10px',
				},
			},
			{
				name: 'core/button',
				attributes: {
					text: __( 'Read more' ),
				},
			},
		],
		viewportWidth: 600,
	},
	transforms,
	edit,
	save,
	deprecated,
	variations,
};

export const init = () => {
	const block = initBlock( { name, metadata, settings } );
	registerCanvasVariation( name );
	return block;
};
