import type { TemplateItem } from '@wordpress/blocks';
import { contents as icon } from '@wordpress/icons';
import edit from './edit';
import save from './save';
import deprecated from './deprecated';
import blockJson from './block.json';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import type { AccordionPanelAttributes } from './types';

const metadata: BlockModule< AccordionPanelAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

const TEMPLATE: TemplateItem[] = [ [ 'core/paragraph', {} ] ];

export const settings: BlockModule< AccordionPanelAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	edit,
	save,
	deprecated,
};

export const init = () => initBlock( { name, metadata, settings } );
