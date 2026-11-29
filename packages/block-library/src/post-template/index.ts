import { layout } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import save from './save';
import type { PostTemplateAttributes } from './types';

const { name } = metadata;
export { name };

const typedMetadata =
	metadata as unknown as BlockModule< PostTemplateAttributes >[ 'metadata' ];
export { typedMetadata as metadata };

const TEMPLATE: NonNullable<
	BlockModule< PostTemplateAttributes >[ 'settings' ]
>[ 'template' ] = [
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
	initBlock( { name, metadata: typedMetadata, settings } );
