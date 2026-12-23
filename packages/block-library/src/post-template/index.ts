import type { TemplateItem } from '@wordpress/blocks';
import { layout } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import type { PostTemplateAttributes } from './types';

const metadata =
	blockJson as BlockModule< PostTemplateAttributes >[ 'metadata' ];
const { name } = blockJson;
export { metadata, name };

const TEMPLATE: TemplateItem[] = [
	[ 'core/post-title' ],
	[
		'core/post-date',
		{
			metadata: {
				bindings: {
					datetime: {
						source: 'core/post-data',
						args: { field: 'date' },
					},
				},
			},
		},
	],
	[ 'core/post-excerpt' ],
];

export const settings: BlockModule< PostTemplateAttributes >[ 'settings' ] = {
	icon: layout,
	template: TEMPLATE,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
