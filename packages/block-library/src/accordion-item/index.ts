import type { TemplateItem } from '@wordpress/blocks';
import { accordionItem as icon } from '@wordpress/icons';
import edit from './edit';
import save from './save';
import blockJson from './block.json';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import type { AccordionItemAttributes } from './types';

const metadata =
	blockJson as BlockModule< AccordionItemAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

const TEMPLATE: TemplateItem[] = [
	[ 'core/accordion-heading' ],
	[ 'core/accordion-panel' ],
];

export const settings: BlockModule< AccordionItemAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	templateInsertUpdatesSelection: true,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
