import { blockDefault as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import type { OverrideAttributes } from './types';

const metadata: BlockModule< OverrideAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< OverrideAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
