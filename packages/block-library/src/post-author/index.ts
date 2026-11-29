import { __ } from '@wordpress/i18n';
import { postAuthor as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import type { PostAuthorAttributes } from './types';

const { name } = metadata;
export { name };

const typedMetadata =
	metadata as BlockModule< PostAuthorAttributes >[ 'metadata' ];
export { typedMetadata as metadata };

export const settings: BlockModule< PostAuthorAttributes >[ 'settings' ] = {
	icon,
	example: {
		viewportWidth: 350,
		attributes: {
			showBio: true,
			byline: __( 'Posted by' ),
		},
	},
	edit,
};

export const init = () =>
	initBlock( { name, metadata: typedMetadata, settings } );
