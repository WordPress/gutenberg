import { postComments as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import deprecated from './deprecated';
import edit from './edit';
import save from './save';
import TEMPLATE from './edit/template';
import type { CommentsAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< CommentsAttributes >[ 'settings' ] = {
	icon,
	example: {},
	template: TEMPLATE,
	edit,
	save,
	deprecated,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< CommentsAttributes >[ 'metadata' ],
		settings,
	} );
