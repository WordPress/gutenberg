import { __ } from '@wordpress/i18n';
import { html as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';
import type { HtmlAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< HtmlAttributes >[ 'settings' ] = {
	icon,
	example: {
		innerContent: [
			'<marquee>' +
				__( 'Welcome to the wonderful world of blocks…' ) +
				'</marquee>',
		],
	},
	edit,
	save,
	transforms,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< HtmlAttributes >[ 'metadata' ],
		settings,
	} );
