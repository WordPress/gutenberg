import type { TemplateItem } from '@wordpress/blocks';
import { layout as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import type { BlockModule } from '../utils/types';
import type { TermTemplateAttributes } from './types';

const metadata =
	blockJson as BlockModule< TermTemplateAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

const TEMPLATE: TemplateItem[] = [ [ 'core/term-name' ] ];

export const settings: BlockModule< TermTemplateAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	edit,
	save,
	example: {},
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
