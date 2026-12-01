import { loop as icon } from '@wordpress/icons';
import type { TemplateItem } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import save from './save';
import variations from './variations';
import type { BlockModule } from '../utils/types';
import type { TermsQueryAttributes } from './types';

const { name } = metadata;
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
		metadata:
			metadata as unknown as BlockModule< TermsQueryAttributes >[ 'metadata' ],
		settings,
	} );
