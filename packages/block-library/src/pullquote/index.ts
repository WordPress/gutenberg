import { __ } from '@wordpress/i18n';
import { pullquote as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { PullQuoteAttributes } from './types';

const metadata = blockJson as BlockModule< PullQuoteAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< PullQuoteAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			value:
				// translators: Quote serving as example for the Pullquote block. Attributed to Matt Mullenweg.
				__(
					'One of the hardest things to do in technology is disrupt yourself.'
				),
			citation: __( 'Matt Mullenweg' ),
		},
	},
	transforms,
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
