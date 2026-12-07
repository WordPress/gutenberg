import { __ } from '@wordpress/i18n';
import { tabPanel as icon } from '@wordpress/icons';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import edit from './edit';
import save from './save';
import blockJson from './block.json';
import type { BlockModule } from '../utils/types';
import type { TabPanelAttributes } from './types';

const TEMPLATE: BlockConfiguration[ 'template' ] = [
	[
		'core/paragraph',
		{
			placeholder: __( 'Type / to choose a block' ),
		},
	],
];

const metadata = blockJson as BlockModule< TabPanelAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< TabPanelAttributes >[ 'settings' ] = {
	icon,
	template: TEMPLATE,
	__experimentalLabel( attributes, { context } ) {
		const { label } = attributes;

		const customName = attributes?.metadata?.name;
		const hasLabel = label?.trim().length > 0;

		if ( context === 'list-view' && ( customName || hasLabel ) ) {
			return customName || label;
		}

		if ( context === 'breadcrumb' && customName ) {
			return customName;
		}

		return undefined;
	},
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
