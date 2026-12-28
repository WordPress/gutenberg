import { accordionHeading as icon } from '@wordpress/icons';
import edit from './edit';
import save from './save';
import blockJson from './block.json';
import initBlock from '../utils/init-block';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { AccordionHeadingAttributes } from './types';

const metadata: BlockModule< AccordionHeadingAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< AccordionHeadingAttributes >[ 'settings' ] =
	{
		icon,
		edit,
		save,
		deprecated,
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
