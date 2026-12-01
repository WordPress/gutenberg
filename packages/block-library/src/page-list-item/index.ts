import { page as icon } from '@wordpress/icons';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import type { PageListItemAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< PageListItemAttributes >[ 'settings' ] = {
	__experimentalLabel: ( { label } ) => label,
	icon,
	example: {},
	edit: edit as BlockConfiguration< PageListItemAttributes >[ 'edit' ],
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as BlockModule< PageListItemAttributes >[ 'metadata' ],
		settings,
	} );
