import type { TemplateItem } from '@wordpress/blocks';
import { accordionItem as icon } from '@wordpress/icons';
import edit from './edit';
import save from './save';
import metadata from './block.json';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import type { AccordionItemAttributes } from './types';

const { name } = metadata;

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
		metadata:
			metadata as BlockModule< AccordionItemAttributes >[ 'metadata' ],
		settings,
	} );
