import { loop as icon } from '@wordpress/icons';
import type { TemplateItem } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import variations from './variations';
import type { BlockModule } from '../utils/types';
import type { TermsQueryAttributes } from './types';

const metadata = blockJson as BlockModule< TermsQueryAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

const TEMPLATE: TemplateItem[] = [ [ 'core/term-template' ] ];

export const settings: BlockModule< TermsQueryAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	edit,
	save,
	example: {},
	variations,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
