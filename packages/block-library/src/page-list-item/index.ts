import { page as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import type { PageListItemAttributes } from './types';

const metadata: BlockModule< PageListItemAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< PageListItemAttributes >[ 'settings' ] = {
	__experimentalLabel: ( { label } ) => label,
	icon,
	example: {},
	edit,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
