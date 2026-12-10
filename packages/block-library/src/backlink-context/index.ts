import { quote as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import type { BlockModule } from '../utils/types';
import type { BacklinkContextAttributes } from './types';

const metadata =
	blockJson as BlockModule< BacklinkContextAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< BacklinkContextAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () => initBlock( { name, metadata, settings } );
