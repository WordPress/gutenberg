import type { TemplateItem } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { accordion as icon } from '@wordpress/icons';
import edit from './edit';
import save from './save';
import metadata from './block.json';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import type { AccordionAttributes } from './types';

const { name } = metadata;

export { metadata, name };

const TEMPLATE: TemplateItem[] = [ [ 'core/accordion-item' ] ];

export const settings: BlockModule< AccordionAttributes >[ 'settings' ] = {
	icon,
	example: {
		innerBlocks: [
			{
				name: 'core/accordion-item',
				innerBlocks: [
					{
						name: 'core/accordion-heading',
						attributes: {
							title: __(
								'Lorem ipsum dolor sit amet, consectetur.'
							),
						},
					},
				],
			},
			{
				name: 'core/accordion-item',
				innerBlocks: [
					{
						name: 'core/accordion-heading',
						attributes: {
							title: __(
								'Suspendisse commodo lacus, interdum et.'
							),
						},
					},
				],
			},
		],
	},
	template: TEMPLATE,
	templateInsertUpdatesSelection: true,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata: metadata as BlockModule< AccordionAttributes >[ 'metadata' ],
		settings,
	} );
