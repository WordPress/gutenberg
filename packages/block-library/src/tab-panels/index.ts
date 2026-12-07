import { contents as icon } from '@wordpress/icons';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import edit from './edit';
import save from './save';
import blockJson from './block.json';
import type { BlockModule } from '../utils/types';

/**
 * Initial template applied only when the block is first inserted (i.e. when
 * inner blocks are empty). templateLock is false, so this is never applied to
 * existing blocks that already have tab panels saved.
 */
const TAB_PANELS_TEMPLATE: BlockConfiguration[ 'template' ] = [
	[ 'core/tab-panel' ],
	[ 'core/tab-panel' ],
];

const metadata: BlockModule[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule[ 'settings' ] = {
	icon,
	template: TAB_PANELS_TEMPLATE,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
